package httpapi

import (
	"log/slog"
	"net/http"
	"regexp"
	"strings"
)

// clientEvent is one anonymous progress or error report from the game client.
// It never carries answers, picks, player names or the uid: only where a session is and whether the client broke.
type clientEvent struct {
	Name       string `json:"name"`
	Session    string `json:"session"`
	Segment    string `json:"segment"`
	Lang       string `json:"lang"`
	ElapsedSec int    `json:"elapsedSec"`
	Message    string `json:"message,omitempty"`
}

const maxEventMessage = 300

var sessionPattern = regexp.MustCompile(`^[0-9a-f]{16}$`)

var eventSegments = map[string]bool{
	"title": true, "prologue": true, "hub": true, "ep_lumi": true, "ep_moka": true, "ep_echo": true, "ep_or": true,
	"interlude_1": true, "interlude_2": true, "interlude_3": true, "festival": true, "gate": true, "confession": true, "result": true,
}

func (e clientEvent) valid() bool {
	if !sessionPattern.MatchString(e.Session) || !eventSegments[e.Segment] || (e.Lang != "ko" && e.Lang != "en") || e.ElapsedSec < 0 || e.ElapsedSec > 86400 {
		return false
	}
	switch e.Name {
	case "segment_enter":
		return e.Message == ""
	case "client_error":
		return e.Message != "" && len(e.Message) <= maxEventMessage
	}
	return false
}

func handleEvent(logger *slog.Logger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var e clientEvent
		if DecodeJSON(w, r, &e) != nil {
			return
		}
		if !e.valid() {
			WriteError(w, http.StatusBadRequest, "invalid_request")
			return
		}
		// Control characters would let a client forge extra log lines in text log sinks.
		message := strings.Map(func(r rune) rune {
			if r < 0x20 || r == 0x7f {
				return ' '
			}
			return r
		}, e.Message)
		logger.Info("client_event", "name", e.Name, "session", e.Session, "segment", e.Segment, "lang", e.Lang, "elapsed_sec", e.ElapsedSec, "message", message)
		w.WriteHeader(http.StatusNoContent)
	}
}
