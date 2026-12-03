package play

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

// Deterministic replays: seeded whole-play simulations, recorded bug replays
// in testdata/replays, and a fuzz target over command sequences.

// checkInvariants is the minimum every step must keep: a rejected command
// leaves the document byte-identical, and saved answers are never rewritten.
func checkInvariants(before, after *Doc, cmd Command, accepted bool) error {
	if !accepted {
		a, _ := json.Marshal(before)
		b, _ := json.Marshal(after)
		if string(a) != string(b) {
			return fmt.Errorf("rejected %+v changed the document", cmd)
		}
		return nil
	}
	if len(after.Snapshot.Answers) < len(before.Snapshot.Answers) || !reflect.DeepEqual(after.Snapshot.Answers[:len(before.Snapshot.Answers)], before.Snapshot.Answers) {
		return fmt.Errorf("%+v rewrote saved answers", cmd)
	}
	return nil
}

func TestSimulatedPlaysReachTheResultAndReplayIdentically(t *testing.T) {
	r := newSimRun(t)
	seeds := 16
	if testing.Short() {
		seeds = 4
	}
	for seed := int64(1); seed <= int64(seeds); seed++ {
		t.Run(fmt.Sprint("seed-", seed), func(t *testing.T) {
			doc, trace, err := r.walk(seed, 3000, 0.2)
			if err != nil {
				t.Fatalf("seed %d: %v", seed, err)
			}
			if doc.Snapshot.Segment != "result" || len(doc.Snapshot.Answers) != 42 || len(doc.Snapshot.CompletedEpisodes) != 4 {
				t.Fatalf("seed %d did not finish in %d steps: %s", seed, len(trace.Steps), describe(doc))
			}
			again, err := r.replay(trace)
			if err != nil {
				t.Fatal(err)
			}
			a, _ := json.Marshal(doc)
			b, _ := json.Marshal(again)
			if string(a) != string(b) {
				t.Fatalf("seed %d: replay diverged", seed)
			}
		})
	}
}

// A recorded replay. Steps are commands or macros; "expect" is "accept" (default) or "reject".
type replayFile struct {
	Bug   string `json:"bug"`
	Fixed string `json:"fixed"`
	Steps []struct {
		Macro   string  `json:"macro,omitempty"`
		Command Command `json:"command"`
		Expect  string  `json:"expect,omitempty"`
		// Snapshot fields that must hold after this step, compared as JSON.
		Then map[string]json.RawMessage `json:"then,omitempty"`
	} `json:"steps"`
}

func fixtureCommands(t *testing.T, npc string) []Command {
	t.Helper()
	var f struct {
		Success []struct {
			Commands []Command `json:"commands"`
		} `json:"success"`
	}
	readSimJSON(t, "../../../content/quests/fixtures/"+npc+"-errand.json", &f)
	return f.Success[0].Commands
}

// expand turns a macro into commands. "answers" answers the current segment
// with "a". "segment" also picks a festival companion when needed and finishes it.
// "errand:<npc>" plays that errand's recorded success path.
func (r *simRun) expand(t *testing.T, doc Doc, macro string) []Command {
	t.Helper()
	if npc, ok := strings.CutPrefix(macro, "errand:"); ok {
		return fixtureCommands(t, npc)
	}
	if macro != "segment" && macro != "answers" {
		t.Fatalf("unknown macro %q", macro)
	}
	var out []Command
	for _, id := range r.content.items[doc.Snapshot.Segment] {
		out = append(out, Command{Kind: "choice", ItemID: id, Pick: "a"})
	}
	if macro == "answers" {
		return out
	}
	if doc.Snapshot.Segment == "festival" {
		out = append(out, Command{Kind: "festival_companion", NPCID: "lumi"})
	}
	return append(out, Command{Kind: "finish_segment"})
}

func TestRecordedBugReplays(t *testing.T) {
	r := newSimRun(t)
	files, err := filepath.Glob("testdata/replays/*.json")
	if err != nil || len(files) == 0 {
		t.Fatalf("no replays: %v", err)
	}
	for _, file := range files {
		t.Run(strings.TrimSuffix(filepath.Base(file), ".json"), func(t *testing.T) {
			var replay replayFile
			readSimJSON(t, file, &replay)
			if replay.Bug == "" || replay.Fixed == "" {
				t.Fatal("a replay must name the bug and where it was fixed")
			}
			doc := newSimDoc()
			for i, step := range replay.Steps {
				cmds := []Command{step.Command}
				if step.Macro != "" {
					cmds = r.expand(t, doc, step.Macro)
				}
				for _, cmd := range cmds {
					accepted, err := r.apply(&doc, cmd)
					if err != nil {
						t.Fatalf("step %d: %v", i+1, err)
					}
					if want := step.Expect != "reject"; accepted != want {
						t.Fatalf("step %d %+v: accepted=%v, want %v (%s)", i+1, cmd, accepted, want, describe(doc))
					}
				}
				if len(step.Then) > 0 {
					var got map[string]json.RawMessage
					raw, _ := json.Marshal(doc.Snapshot)
					_ = json.Unmarshal(raw, &got)
					for key, want := range step.Then {
						if !jsonEqual(got[key], want) {
							t.Fatalf("step %d: %s = %s, want %s", i+1, key, got[key], want)
						}
					}
				}
			}
		})
	}
}

func jsonEqual(a, b json.RawMessage) bool {
	var x, y any
	if len(a) == 0 {
		a = json.RawMessage("null")
	}
	_ = json.Unmarshal(a, &x)
	_ = json.Unmarshal(b, &y)
	return reflect.DeepEqual(x, y)
}

// FuzzPlayCommands drives the engine with arbitrary byte strings. Each byte
// below 192 picks one of the currently accepted proposals; the rest pick any
// command from the pool, which is usually rejected. Run longer with
// `go test ./internal/play -fuzz FuzzPlayCommands`.
func FuzzPlayCommands(f *testing.F) {
	for _, seed := range [][]byte{{}, {0, 0, 0, 0}, {255, 1, 254, 2, 253}, []byte("abraxas replay fuzz seed"), make([]byte, 400)} {
		f.Add(seed)
	}
	r := newSimRun(f)
	f.Fuzz(func(t *testing.T, input []byte) {
		doc := newSimDoc()
		for i, b := range input {
			var cmd Command
			if b < 192 {
				valid := r.valid(doc, r.content.proposals(doc.Snapshot))
				if len(valid) == 0 {
					if doc.Snapshot.Segment == "result" {
						return
					}
					t.Fatalf("softlock after %d bytes: %s", i, describe(doc))
				}
				cmd = valid[int(b)%len(valid)]
			} else {
				cmd = r.pool[(int(b)*7919+i)%len(r.pool)]
			}
			if _, err := r.apply(&doc, cmd); err != nil {
				t.Fatalf("byte %d: %v", i, err)
			}
		}
	})
}

func TestReplayFilesAreCanonicalJSON(t *testing.T) {
	files, _ := filepath.Glob("testdata/replays/*.json")
	for _, file := range files {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		var v replayFile
		dec := json.NewDecoder(strings.NewReader(string(raw)))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&v); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
	}
}

// The accepted commands of one seeded walk are kept as a shared fixture so the
// client can replay the same play (client/src/net/pending.replay.test.ts).
// Regenerate with ABRAXAS_UPDATE_REPLAY=1 go test ./internal/play -run SharedPlay.
func TestSharedPlayFixtureIsCurrent(t *testing.T) {
	const path = "../../../content/quests/fixtures/full-play.json"
	r := newSimRun(t)
	doc, trace, err := r.walk(7, 3000, 0)
	if err != nil || doc.Snapshot.Segment != "result" {
		t.Fatalf("walk: %v %s", err, describe(doc))
	}
	fixture := struct {
		Seed     int64     `json:"seed"`
		Result   string    `json:"result"`
		Commands []Command `json:"commands"`
	}{Seed: trace.Seed, Result: doc.Snapshot.Result.Type}
	for _, s := range trace.Steps {
		fixture.Commands = append(fixture.Commands, s.Command)
	}
	want, _ := json.MarshalIndent(fixture, "", "  ")
	want = append(want, '\n')
	if os.Getenv("ABRAXAS_UPDATE_REPLAY") == "1" {
		if err := os.WriteFile(path, want, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	got, err := os.ReadFile(path)
	if err != nil || strings.ReplaceAll(string(got), "\r\n", "\n") != string(want) {
		t.Fatalf("%s is stale; regenerate it with ABRAXAS_UPDATE_REPLAY=1 (%v)", path, err)
	}
}
