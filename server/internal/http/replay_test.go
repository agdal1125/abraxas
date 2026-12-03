package httpapi_test

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"

	httpapi "github.com/agdal1125/abraxas/server/internal/http"
	"github.com/agdal1125/abraxas/server/internal/play"
	"github.com/agdal1125/abraxas/server/internal/store"
)

// fullPlay is one complete play, built from the content files: every segment
// answered with "a" and every errand's recorded success path.
func fullPlay(t *testing.T) []play.Command {
	t.Helper()
	var items struct {
		Items []struct {
			ID      string `json:"id"`
			Segment string `json:"segment"`
		} `json:"items"`
		Tiebreakers []struct {
			ID string `json:"id"`
		} `json:"tiebreakers"`
	}
	readJSON(t, "../../../content/scoring/items.json", &items)
	answer := func(segment string) []play.Command {
		var out []play.Command
		for _, i := range items.Items {
			if i.Segment == segment {
				out = append(out, play.Command{Kind: "choice", ItemID: i.ID, Pick: "a"})
			}
		}
		return out
	}
	finish := play.Command{Kind: "finish_segment"}
	path := append(answer("prologue"), finish)
	for i, npc := range []string{"lumi", "moka", "echo", "or"} {
		var f struct {
			Success []struct {
				Commands []play.Command `json:"commands"`
			} `json:"success"`
		}
		readJSON(t, "../../../content/quests/fixtures/"+npc+"-errand.json", &f)
		path = append(path, f.Success[0].Commands...)
		if i < 3 {
			path = append(append(path, answer(fmt.Sprintf("interlude_%d", i+1))...), finish)
		}
	}
	path = append(append(path, answer("festival")...), play.Command{Kind: "festival_companion", NPCID: "echo"}, finish)
	for _, tb := range items.Tiebreakers {
		path = append(path, play.Command{Kind: "choice", ItemID: tb.ID, Pick: "b"})
	}
	return append(path, finish, play.Command{Kind: "confess", NPCID: "echo", IdealAura: "spark", IdealBond: "horizon", Reason: "drawn"})
}

func readJSON(t *testing.T, path string, v any) {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(raw, v); err != nil {
		t.Fatal(err)
	}
}

// A seeded unreliable network between one client and the server: responses
// get lost, old requests arrive late, and a stale revision forces a refetch.
// Whatever the faults, the server must end where a clean run ends, and the
// revision must count each command exactly once.
func TestTransportFaultReplays(t *testing.T) {
	const id = "22222222-2222-4222-8222-222222222222"
	engine, err := play.Load("../../../content", "fixture-version")
	if err != nil {
		t.Fatal(err)
	}
	path := fullPlay(t)
	run := func(seed int64) play.Snapshot {
		t.Helper()
		rng := rand.New(rand.NewSource(seed))
		mem := store.NewMemory()
		if _, _, err := mem.Create(context.Background(), "one", "create", play.NewDoc(play.NewSnapshot(id, "fixture-version"))); err != nil {
			t.Fatal(err)
		}
		router := httpapi.NewPlayRouter(nil, httpapi.PlayConfig{Store: mem, Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}, AllowMissingAppCheck: true})
		send := func(key int, revision int64, cmd play.Command) (int, string) {
			body, _ := json.Marshal(map[string]any{"expectedRevision": revision, "command": cmd})
			req := httptest.NewRequest("POST", "/v1/plays/"+id+"/commands", strings.NewReader(string(body)))
			req.Header.Set("Authorization", "Bearer one")
			req.Header.Set("Idempotency-Key", fmt.Sprintf("00000000-0000-4000-8000-%012d", key))
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, req)
			return rec.Code, rec.Body.String()
		}
		saved := func() string {
			d, err := mem.Get(context.Background(), "one", id)
			if err != nil {
				t.Fatal(err)
			}
			raw, _ := json.Marshal(d)
			return string(raw)
		}
		type sent struct {
			key      int
			revision int64
			cmd      play.Command
			body     string
		}
		var history []sent
		key, revision := 0, int64(0)
		for i, cmd := range path {
			key++
			if rng.Intn(5) == 0 && revision > 0 {
				// The client's revision is stale: the server refuses without applying, the client refetches.
				before := saved()
				if code, body := send(key, revision-1, cmd); code != 409 || !strings.Contains(body, "revision_conflict") {
					t.Fatalf("seed %d step %d stale revision: %d %s", seed, i, code, body)
				}
				if saved() != before {
					t.Fatalf("seed %d step %d: refused stale command changed state", seed, i)
				}
				key++
			}
			code, body := send(key, revision, cmd)
			if code != 200 {
				t.Fatalf("seed %d step %d %+v: %d %s", seed, i, cmd, code, body)
			}
			if rng.Intn(4) == 0 {
				// The response was lost: the retry with the same key must return the same answer and change nothing.
				before := saved()
				if retry, again := send(key, revision, cmd); retry != 200 || again != body {
					t.Fatalf("seed %d step %d lost-response retry: %d %s", seed, i, retry, again)
				}
				if saved() != before {
					t.Fatalf("seed %d step %d: retry changed state", seed, i)
				}
			}
			history = append(history, sent{key, revision, cmd, body})
			revision++
			if rng.Intn(6) == 0 {
				// A request from earlier arrives late: it must replay its old receipt, not apply again.
				old := history[rng.Intn(len(history))]
				before := saved()
				if code, again := send(old.key, old.revision, old.cmd); code != 200 || !sameReceipt(again, old.body) {
					t.Fatalf("seed %d step %d late duplicate of key %d: %d %s", seed, i, old.key, code, again)
				}
				if saved() != before {
					t.Fatalf("seed %d step %d: late duplicate changed state", seed, i)
				}
			}
		}
		d, _ := mem.Get(context.Background(), "one", id)
		if d.Snapshot.Revision != int64(len(path)) {
			t.Fatalf("seed %d: revision %d after %d commands", seed, d.Snapshot.Revision, len(path))
		}
		return d.Snapshot
	}
	comparable := func(s play.Snapshot) play.Snapshot {
		s.Moka.CompletedAt, s.Lumi.CompletedAt, s.Echo.CompletedAt, s.Or.CompletedAt = nil, nil, nil, nil
		return s
	}
	clean := comparable(run(0))
	if clean.Segment != "result" || clean.Result == nil {
		t.Fatalf("clean run did not finish: %+v", clean)
	}
	for seed := int64(1); seed <= 12; seed++ {
		if got := comparable(run(seed)); !reflect.DeepEqual(got, clean) {
			t.Fatalf("seed %d ended differently from the clean run", seed)
		}
	}
}

func sameReceipt(a, b string) bool {
	var x, y struct {
		Receipt play.Receipt `json:"receipt"`
	}
	return json.Unmarshal([]byte(a), &x) == nil && json.Unmarshal([]byte(b), &y) == nil && reflect.DeepEqual(x, y)
}
