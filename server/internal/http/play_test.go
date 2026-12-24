package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"

	httpapi "github.com/agdal1125/abraxas/server/internal/http"
	"github.com/agdal1125/abraxas/server/internal/play"
	"github.com/agdal1125/abraxas/server/internal/store"
)

func TestDevelopmentAuthRequiresLoopback(t *testing.T) {
	for _, addr := range []string{":8080", "0.0.0.0:8080", "[::1]:8080", "example.com:8080"} {
		if _, err := httpapi.DevelopmentVerifier(true, addr); err == nil {
			t.Fatalf("allowed %s", addr)
		}
	}
	for _, addr := range []string{"127.0.0.1:8080", "localhost:8080"} {
		v, err := httpapi.DevelopmentVerifier(true, addr)
		if err != nil {
			t.Fatal(err)
		}
		uid, err := v.VerifyIDToken(context.Background(), "dev-alice")
		if err != nil || uid != "alice" {
			t.Fatal(uid, err)
		}
		if _, err = v.VerifyIDToken(context.Background(), "dev-"); err == nil {
			t.Fatal("empty uid accepted")
		}
	}
	if v, err := httpapi.DevelopmentVerifier(false, ":8080"); err != nil || v != nil {
		t.Fatal(v, err)
	}
}

func TestPlayRequestLogUsesRoutePattern(t *testing.T) {
	logger, logs := newSilentLogger()
	router := httpapi.NewPlayRouter(logger, httpapi.PlayConfig{})
	req := httptest.NewRequest("POST", "/v1/plays/private-play-id/commands?token=secret-query", nil)
	req.Header.Set("Authorization", "Bearer secret-token")
	router.ServeHTTP(httptest.NewRecorder(), req)
	log := logs.String()
	if !strings.Contains(log, `"route":"POST /v1/plays/{playId}/commands"`) || strings.Contains(log, "private-play-id") || strings.Contains(log, "secret-") {
		t.Fatalf("unsafe or missing route: %s", log)
	}
}

func TestMokaTransportAndConcurrency(t *testing.T) {
	const id = "11111111-1111-4111-8111-111111111111"
	engine, err := play.Load("../../../content", "fixture-version")
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile("../../../content/quests/fixtures/moka-errand.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Initial     play.Snapshot `json:"initial"`
		CompletedAt string        `json:"completedAt"`
		Success     []struct {
			Commands []play.Command `json:"commands"`
		} `json:"success"`
	}
	if err = json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	initial := play.NewSnapshot(fixture.Initial.PlayID, fixture.Initial.ContentVersion)
	fixture.Initial.Lumi, fixture.Initial.Echo, fixture.Initial.Or = initial.Lumi, initial.Echo, initial.Or
	fixture.Initial.PlayID = id
	mem := store.NewMemory()
	if _, _, err = mem.Create(context.Background(), "one", "create", play.NewDoc(fixture.Initial)); err != nil {
		t.Fatal(err)
	}
	logger, logs := newSilentLogger()
	router := httpapi.NewPlayRouter(logger, httpapi.PlayConfig{Store: mem, Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one", "two": "two"}}, AllowMissingAppCheck: true})
	request := func(key, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "/v1/plays/"+id+"/commands", strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer one")
		req.Header.Set("Idempotency-Key", key)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		return rec
	}
	key := func(i int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012d", i) }
	for i, cmd := range fixture.Success[0].Commands {
		body, _ := json.Marshal(map[string]any{"expectedRevision": i, "command": cmd})
		got := request(key(i+1), string(body))
		if got.Code != 200 {
			t.Fatalf("%d: %d %s", i, got.Code, got.Body)
		}
	}
	d, err := mem.Get(context.Background(), "one", id)
	if err != nil {
		t.Fatal(err)
	}
	if d.Snapshot.Revision != int64(len(fixture.Success[0].Commands)) || len(d.CompletedErrands) != 1 || !d.Events["moka-errand-completed"] {
		t.Fatalf("completion: %+v", d)
	}
	before, _ := json.Marshal(d)
	duplicate := request(key(90), `{"expectedRevision":0,"command":{"kind":"complete","targetId":"B"}}`)
	if duplicate.Code != 200 {
		t.Fatal(duplicate.Code, duplicate.Body)
	}
	same := request(key(91), `{"expectedRevision":0,"command":{"kind":"choice","itemId":"moka_01","pick":"a"}}`)
	if same.Code != 200 {
		t.Fatal(same.Code, same.Body)
	}
	locked := request(key(92), `{"expectedRevision":0,"command":{"kind":"choice","itemId":"moka_01","pick":"b"}}`)
	if locked.Code != 409 || !strings.Contains(locked.Body.String(), "choice_locked") {
		t.Fatal(locked.Code, locked.Body)
	}
	after, _ := mem.Get(context.Background(), "one", id)
	rawAfter, _ := json.Marshal(after)
	if string(before) != string(rawAfter) {
		t.Fatal("duplicate changed saved state")
	}
	if strings.Contains(logs.String(), id) {
		t.Fatal("play ID leaked into request log")
	}

	concurrent := store.NewMemory()
	doc := play.NewDoc(fixture.Initial)
	for _, cmd := range fixture.Success[0].Commands[:2] { // open and choose a route: the basket is already in hand
		if _, err := engine.Apply(&doc, cmd, fixture.CompletedAt); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := concurrent.Create(context.Background(), "one", "create", doc); err != nil {
		t.Fatal(err)
	}
	router = httpapi.NewPlayRouter(logger, httpapi.PlayConfig{Store: concurrent, Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}, AllowMissingAppCheck: true})
	commands := []string{`{"expectedRevision":0,"command":{"kind":"set_down","targetId":"moka-rest"}}`, `{"expectedRevision":0,"command":{"kind":"deliver","targetId":"moka-workshop-dropoff"}}`}
	results := make([]int, 2)
	var wg sync.WaitGroup
	for i := range commands {
		wg.Add(1)
		go func(i int) { defer wg.Done(); results[i] = request(key(i+100), commands[i]).Code }(i)
	}
	wg.Wait()
	if !((results[0] == 200 && results[1] == 409) || (results[0] == 409 && results[1] == 200)) {
		t.Fatalf("concurrent results %v", results)
	}
	otherEngine, err := play.Load("../../../content", "other-version")
	if err != nil {
		t.Fatal(err)
	}
	router = httpapi.NewPlayRouter(logger, httpapi.PlayConfig{Store: concurrent, Engine: otherEngine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}, AllowMissingAppCheck: true})
	mismatch := request(key(200), commands[0])
	if mismatch.Code != 409 || !strings.Contains(mismatch.Body.String(), "content_version_unavailable") {
		t.Fatal(mismatch.Code, mismatch.Body)
	}
}

func TestResidentReceiptsAndStrictCommands(t *testing.T) {
	const id = "11111111-1111-4111-8111-111111111111"
	engine, err := play.Load("../../../content", "fixture-version")
	if err != nil {
		t.Fatal(err)
	}
	for _, npc := range []string{"lumi", "moka", "echo", "or"} {
		t.Run(npc, func(t *testing.T) {
			raw, err := os.ReadFile("../../../content/quests/fixtures/" + npc + "-errand.json")
			if err != nil {
				t.Fatal(err)
			}
			var f struct {
				Initial play.Snapshot `json:"initial"`
				Success []struct {
					Commands []play.Command `json:"commands"`
				} `json:"success"`
			}
			if err := json.Unmarshal(raw, &f); err != nil {
				t.Fatal(err)
			}
			if npc == "moka" {
				initial := play.NewSnapshot(id, "fixture-version")
				f.Initial.Lumi, f.Initial.Echo, f.Initial.Or = initial.Lumi, initial.Echo, initial.Or
			}
			f.Initial.PlayID = id
			mem := store.NewMemory()
			if _, _, err := mem.Create(context.Background(), "one", "create", play.NewDoc(f.Initial)); err != nil {
				t.Fatal(err)
			}
			router := httpapi.NewPlayRouter(nil, httpapi.PlayConfig{Store: mem, Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}, AllowMissingAppCheck: true})
			request := func(key int, body string) *httptest.ResponseRecorder {
				t.Helper()
				req := httptest.NewRequest("POST", "/v1/plays/"+id+"/commands", strings.NewReader(body))
				req.Header.Set("Authorization", "Bearer one")
				req.Header.Set("Idempotency-Key", fmt.Sprintf("00000000-0000-4000-8000-%012d", key))
				rec := httptest.NewRecorder()
				router.ServeHTTP(rec, req)
				return rec
			}
			var firstChoice, lastBody string
			var lastKey int
			var original string
			for i, cmd := range f.Success[0].Commands {
				if cmd.Kind == "place_piece" {
					before, _ := mem.Get(context.Background(), "one", id)
					bad, _ := json.Marshal(map[string]any{"expectedRevision": i, "command": map[string]string{"kind": "place_piece", "pieceId": "unknown", "slotId": cmd.SlotID}})
					got := request(800+i, string(bad))
					if got.Code != 422 {
						t.Fatalf("unknown piece: %d %s", got.Code, got.Body)
					}
					after, _ := mem.Get(context.Background(), "one", id)
					b, _ := json.Marshal(before)
					a, _ := json.Marshal(after)
					if string(a) != string(b) {
						t.Fatal("invalid piece mutated state")
					}
				}
				body, _ := json.Marshal(map[string]any{"expectedRevision": i, "command": cmd})
				got := request(i+1, string(body))
				if got.Code != 200 {
					t.Fatalf("%d: %d %s", i, got.Code, got.Body)
				}
				if cmd.Kind == "choice" && firstChoice == "" {
					firstChoice = string(body)
				}
				if cmd.Kind == "complete" {
					lastBody, lastKey, original = string(body), i+1, got.Body.String()
				}
			}
			before, _ := mem.Get(context.Background(), "one", id)
			saved, _ := json.Marshal(before)
			if got := request(lastKey, lastBody); got.Code != 200 || got.Body.String() != original {
				t.Fatalf("lost response retry: %d %s", got.Code, got.Body)
			}
			if got := request(lastKey, firstChoice); got.Code != 409 || !strings.Contains(got.Body.String(), "idempotency_conflict") {
				t.Fatal(got.Code, got.Body)
			}
			if got := request(500, lastBody); got.Code != 200 || got.Body.String() != original {
				t.Fatalf("semantic complete: %d %s", got.Code, got.Body)
			}
			if got := request(501, firstChoice); got.Code != 200 {
				t.Fatal(got.Code, got.Body)
			}
			changed := strings.Replace(firstChoice, `"pick":"a"`, `"pick":"b"`, 1)
			if got := request(502, changed); got.Code != 409 || !strings.Contains(got.Body.String(), "choice_locked") {
				t.Fatal(got.Code, got.Body)
			}
			for _, body := range []string{`{"expectedRevision":0,"command":{"kind":"place_piece","pieceId":"x","slotId":"y","extra":"z"}}`, `{"expectedRevision":0,"command":{"kind":"place_piece","pieceId":null,"slotId":"y"}}`, `{"expectedRevision":0,"command":{"kind":"place_piece","pieceId":"x","slotId":"bad id"}}`} {
				if got := request(503, body); got.Code != 400 {
					t.Fatal(got.Code, got.Body)
				}
			}
			after, _ := mem.Get(context.Background(), "one", id)
			current, _ := json.Marshal(after)
			if string(saved) != string(current) {
				t.Fatal("retry or error mutated state")
			}
		})
	}
}

func TestPlayHTTP(t *testing.T) {
	engine, err := play.Load("../../../content", "test-version")
	if err != nil {
		t.Fatal(err)
	}
	router := httpapi.NewPlayRouter(nil, httpapi.PlayConfig{Store: store.NewMemory(), Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one", "two": "two"}}, AllowMissingAppCheck: true})
	request := func(method, path, token, key, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Authorization", "Bearer "+token)
		if key != "" {
			req.Header.Set("Idempotency-Key", key)
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		return rec
	}
	key := "00000000-0000-4000-8000-000000000001"
	created := request("POST", "/v1/plays", "one", key, "{}")
	if created.Code != http.StatusCreated {
		t.Fatal(created.Code, created.Body)
	}
	var snap play.Snapshot
	if err := json.Unmarshal(created.Body.Bytes(), &snap); err != nil {
		t.Fatal(err)
	}
	path := "/v1/plays/" + snap.PlayID
	if got := request("GET", path, "two", "", ""); got.Code != 404 {
		t.Fatal(got.Code, got.Body)
	}
	command := `{"expectedRevision":0,"command":{"kind":"choice","itemId":"prologue_01","pick":"a"}}`
	first := request("POST", path+"/commands", "one", key, command)
	if first.Code != 200 {
		t.Fatal(first.Code, first.Body)
	}
	retry := request("POST", path+"/commands", "one", key, command)
	if retry.Code != 200 || retry.Body.String() != first.Body.String() {
		t.Fatal(retry.Code, retry.Body)
	}
	conflict := request("POST", path+"/commands", "one", key, strings.Replace(command, `"a"`, `"b"`, 1))
	if conflict.Code != 409 || !strings.Contains(conflict.Body.String(), "idempotency_conflict") {
		t.Fatal(conflict.Code, conflict.Body)
	}
	bad := request("POST", path+"/commands", "one", "00000000-0000-4000-8000-000000000002", `{"expectedRevision":0,"expectedRevision":0,"command":{"kind":"finish_segment"}}`)
	if bad.Code != 400 {
		t.Fatal(bad.Code, bad.Body)
	}
	for _, body := range []string{`{"expectedRevision":0,"command":{"kind":"finish_segment"},"uid":"two"}`, `{"expectedRevision":null,"command":{"kind":"finish_segment"}}`, `{"expectedRevision":1.5,"command":{"kind":"finish_segment"}}`, `{"expectedRevision":0,"command":{"kind":"finish_segment","targetId":"B"}}`, `{"expectedRevision":0,"command":{"kind":"choice","itemId":null,"pick":"a"}}`, `{"expectedRevision":0,"command":{"kind":"confess","npcId":"moka","idealAura":"shelter","idealBond":"mirror","reason":"invalid"}}`, `{"expectedRevision":0,"command":{"kind":"confess","npcId":"moka","idealAura":"shelter","idealBond":"mirror","reason":"both","outcome":"aligned"}}`, `{"expectedRevision":0,"command":{"kind":"confess","npcId":"moka","reason":"both"}}`, `{"expectedRevision":0,"command":{"kind":"confess","npcId":"moka","idealAura":"mirror","idealBond":"mirror","reason":"both"}}`, `{"expectedRevision":0,"command":{"kind":"confess","npcId":"moka","idealAura":"shelter","idealBond":"shelter","reason":"both"}}`, `{"expectedRevision":0,"command":{"kind":"confess","npcId":"moka","idealAura":null,"idealBond":"mirror","reason":"both"}}`, `{"expectedRevision":0,"command":{"kind":"festival_companion","npcId":"lumi","result":{}}}`} {
		got := request("POST", path+"/commands", "one", "00000000-0000-4000-8000-000000000002", body)
		if got.Code != 400 {
			t.Fatalf("%s: %d %s", body, got.Code, got.Body)
		}
	}
	missing := request("GET", path, "invalid", "", "")
	if missing.Code != 401 || !strings.Contains(missing.Body.String(), "unauthenticated") {
		t.Fatal(missing.Code, missing.Body)
	}
	blocked := httpapi.NewPlayRouter(nil, httpapi.PlayConfig{Store: store.NewMemory(), Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}})
	req := httptest.NewRequest("GET", "/v1/plays/current", nil)
	req.Header.Set("Authorization", "Bearer one")
	rec := httptest.NewRecorder()
	blocked.ServeHTTP(rec, req)
	if rec.Code != 403 || !strings.Contains(rec.Body.String(), "app_check_failed") {
		t.Fatal(rec.Code, rec.Body)
	}
}

func TestConfessStoresIdealAndRepliesToDuplicates(t *testing.T) {
	const id = "11111111-1111-4111-8111-111111111111"
	engine, err := play.Load("../../../content", "test-version")
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile("../../../content/scoring/golden/negative.json")
	if err != nil {
		t.Fatal(err)
	}
	snapshot := play.NewSnapshot(id, "test-version")
	if err := json.Unmarshal(raw, &struct {
		Log any `json:"log"`
	}{&snapshot.Answers}); err != nil {
		t.Fatal(err)
	}
	companion := "moka"
	snapshot.Segment, snapshot.FestivalCompanion = "confession", &companion
	mem := store.NewMemory()
	if _, _, err := mem.Create(context.Background(), "one", "create", play.NewDoc(snapshot)); err != nil {
		t.Fatal(err)
	}
	router := httpapi.NewPlayRouter(nil, httpapi.PlayConfig{Store: mem, Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}, AllowMissingAppCheck: true})
	request := func(key int, revision int, command string) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest("POST", "/v1/plays/"+id+"/commands", strings.NewReader(fmt.Sprintf(`{"expectedRevision":%d,"command":%s}`, revision, command)))
		req.Header.Set("Authorization", "Bearer one")
		req.Header.Set("Idempotency-Key", fmt.Sprintf("00000000-0000-4000-8000-%012d", key))
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		return rec
	}
	confess := `{"kind":"confess","npcId":"or","idealAura":"spark","idealBond":"horizon","reason":"drawn"}`
	first := request(1, 0, confess)
	if first.Code != 200 {
		t.Fatal(first.Code, first.Body)
	}
	var body struct {
		Snapshot struct {
			Segment    string             `json:"segment"`
			Confession map[string]string  `json:"confession"`
			Result     *play.EndingResult `json:"result"`
		} `json:"snapshot"`
	}
	if err := json.Unmarshal(first.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	// The all-negative golden log resonates with echo, so choosing or is a crossing.
	wantConfession := map[string]string{"npcId": "or", "idealAura": "spark", "idealBond": "horizon", "reason": "drawn", "outcome": "crossed"}
	if body.Snapshot.Segment != "result" || fmt.Sprint(body.Snapshot.Confession) != fmt.Sprint(wantConfession) || body.Snapshot.Result == nil || body.Snapshot.Result.ResonantNPCID != "echo" || body.Snapshot.Result.ResonantType != "OLKG" || body.Snapshot.Result.Type != "ILKC" || len(body.Snapshot.Result.NPCTypes) != 4 {
		t.Fatalf("snapshot: %s", first.Body)
	}
	saved, _ := mem.Get(context.Background(), "one", id)
	before, _ := json.Marshal(saved)
	if retry := request(1, 0, confess); retry.Code != 200 || retry.Body.String() != first.Body.String() {
		t.Fatalf("same key: %d %s", retry.Code, retry.Body)
	}
	if again := request(2, 0, confess); again.Code != 200 || again.Body.String() != first.Body.String() {
		t.Fatalf("same command, new key: %d %s", again.Code, again.Body)
	}
	for key, changed := range []string{
		strings.Replace(confess, "spark", "shelter", 1),
		strings.Replace(confess, "horizon", "mirror", 1),
		strings.Replace(confess, "drawn", "both", 1),
		strings.Replace(confess, `"or"`, `"echo"`, 1),
	} {
		if got := request(10+key, 0, changed); got.Code != 409 {
			t.Fatalf("stale changed answer: %d %s", got.Code, got.Body)
		}
		if got := request(20+key, 1, changed); got.Code != 422 {
			t.Fatalf("second confession: %d %s", got.Code, got.Body)
		}
	}
	saved, _ = mem.Get(context.Background(), "one", id)
	if after, _ := json.Marshal(saved); string(before) != string(after) {
		t.Fatal("retry or changed answer mutated the saved confession")
	}
}

func TestClientEventsAreStrictAndAnonymous(t *testing.T) {
	var logs bytes.Buffer
	router := httpapi.NewPlayRouter(slog.New(slog.NewJSONHandler(&logs, nil)), httpapi.PlayConfig{Auth: &fakeVerifier{tokens: map[string]string{"one": "private-uid"}}, AllowMissingAppCheck: true})
	post := func(token, body string) int {
		req := httptest.NewRequest("POST", "/v1/events", strings.NewReader(body))
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		return rec.Code
	}
	enter := `{"name":"segment_enter","session":"0123456789abcdef","segment":"ep_moka","lang":"ko","elapsedSec":90}`
	if got := post("one", enter); got != http.StatusNoContent {
		t.Fatal(got)
	}
	if got := post("", enter); got != http.StatusUnauthorized {
		t.Fatal(got)
	}
	for _, body := range []string{
		`{"name":"segment_enter","session":"0123456789abcdef","segment":"ep_moka","lang":"ko","elapsedSec":90,"pick":"a"}`,
		`{"name":"segment_enter","session":"0123456789abcdef","segment":"ep_moka","lang":"ko","elapsedSec":90,"message":"moka_01=a"}`,
		`{"name":"segment_enter","session":"0123456789abcdef","segment":"moka_01","lang":"ko","elapsedSec":90}`,
		`{"name":"client_error","session":"0123456789abcdef","segment":"ep_moka","lang":"ko","elapsedSec":90,"message":"` + strings.Repeat("x", 301) + `"}`,
	} {
		if got := post("one", body); got != http.StatusBadRequest {
			t.Fatal(got, body)
		}
	}
	if got := post("one", `{"name":"client_error","session":"0123456789abcdef","segment":"gate","lang":"en","elapsedSec":5,"message":"TypeError: x\nforged"}`); got != http.StatusNoContent {
		t.Fatal(got)
	}
	for _, kind := range []string{"error", "unhandledrejection"} {
		body := `{"name":"client_error","session":"0123456789abcdef","segment":"gate","lang":"en","elapsedSec":5,"message":"` + kind + `"}`
		if got := post("one", body); got != http.StatusNoContent || !strings.Contains(logs.String(), `"message":"`+kind+`"`) {
			t.Fatal(got, kind)
		}
	}
	out := logs.String()
	if !strings.Contains(out, `"segment":"ep_moka"`) || !strings.Contains(out, `"message":"other"`) || strings.Contains(out, "forged") || strings.Contains(out, "private-uid") {
		t.Fatal(out)
	}
}

// A player can set the basket down and pick it up again forever, so those receipts
// are capped. Everything else must survive, and a dropped retry must never apply twice.
func TestCarryReceiptsStayBounded(t *testing.T) {
	const id = "33333333-3333-4333-8333-333333333333"
	const limit, toggles = 32, 60
	engine, err := play.Load("../../../content", "fixture-version")
	if err != nil {
		t.Fatal(err)
	}
	mem := store.NewMemory()
	if _, _, err := mem.Create(context.Background(), "one", "create", play.NewDoc(play.NewSnapshot(id, "fixture-version"))); err != nil {
		t.Fatal(err)
	}
	router := httpapi.NewPlayRouter(nil, httpapi.PlayConfig{Store: mem, Engine: engine, Auth: &fakeVerifier{tokens: map[string]string{"one": "one"}}, AllowMissingAppCheck: true, RequestsPerMinute: 10000})
	keyOf := func(i int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012d", i) }
	send := func(key, revision int, cmd play.Command) (int, string) {
		body, _ := json.Marshal(map[string]any{"expectedRevision": revision, "command": cmd})
		req := httptest.NewRequest("POST", "/v1/plays/"+id+"/commands", bytes.NewReader(body))
		req.Header.Set("Authorization", "Bearer one")
		req.Header.Set("Idempotency-Key", keyOf(key))
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		return rec.Code, rec.Body.String()
	}
	load := func() (play.Doc, string) {
		d, err := mem.Get(context.Background(), "one", id)
		if err != nil {
			t.Fatal(err)
		}
		raw, _ := json.Marshal(d)
		return d, string(raw)
	}

	var path []play.Command
	for _, cmd := range fullPlay(t) {
		path = append(path, cmd)
		if cmd.Kind == "choice" && cmd.ItemID == "moka_01" {
			for i := 0; i < toggles; i++ {
				path = append(path, play.Command{Kind: []string{"set_down", "pickup"}[i%2], TargetID: "moka-rest"})
			}
		}
	}
	bodies := make([]string, len(path)) // command i is sent with key i at revision i
	var carry, kept []int
	for i, cmd := range path {
		code, body := send(i, i, cmd)
		if code != 200 {
			t.Fatalf("step %d %+v: %d %s", i, cmd, code, body)
		}
		bodies[i] = body
		if cmd.Kind == "pickup" || cmd.Kind == "set_down" {
			carry = append(carry, i)
		} else {
			kept = append(kept, i)
		}
		if d, _ := load(); len(d.Receipts) != len(kept)+min(len(carry), limit) {
			t.Fatalf("step %d: %d receipts, want %d other and %d carry", i, len(d.Receipts), len(kept), min(len(carry), limit))
		}
	}
	dropped := carry[:len(carry)-limit]
	kept = append(kept, carry[len(carry)-limit:]...)

	d, before := load()
	if d.Snapshot.Segment != "result" || d.Snapshot.Result == nil || d.Snapshot.Revision != int64(len(path)) || len(d.CompletedErrands) != 4 {
		t.Fatalf("play did not finish: %+v", d.Snapshot)
	}
	for _, i := range kept {
		if code, body := send(i, i, path[i]); code != 200 || !sameReceipt(body, bodies[i]) {
			t.Fatalf("retry of step %d %+v: %d %s", i, path[i], code, body)
		}
	}
	for _, i := range dropped {
		if code, body := send(i, i, path[i]); code != 409 || !strings.Contains(body, "revision_conflict") {
			t.Fatalf("dropped retry of step %d: %d %s", i, code, body)
		}
	}
	if _, after := load(); after != before {
		t.Fatal("a retry changed the saved play")
	}
}
