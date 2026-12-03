package play

import (
	"bytes"
	"encoding/json"
	"os"
	"strings"
	"testing"
)

// The client tests read the snapshots the server produces along every errand
// fixture path (content/quests/fixtures/errand-snapshots.json), instead of
// keeping their own copy of the errand rules. Regenerate with
// ABRAXAS_UPDATE_REPLAY=1 go test ./internal/play -run ErrandSnapshot.
func TestErrandSnapshotFixtureIsCurrent(t *testing.T) {
	const path = "../../../content/quests/fixtures/errand-snapshots.json"
	engine, err := Load("../../../content", "fixture-version")
	if err != nil {
		t.Fatal(err)
	}
	out := map[string][][]Snapshot{}
	for _, npc := range simNPCs {
		var f struct {
			Initial     Snapshot `json:"initial"`
			CompletedAt string   `json:"completedAt"`
			Success     []struct {
				Commands []Command `json:"commands"`
			} `json:"success"`
		}
		readSimJSON(t, "../../../content/quests/fixtures/"+npc+"-errand.json", &f)
		if f.Initial.Lumi.Objects == nil {
			defaults := NewSnapshot(f.Initial.PlayID, f.Initial.ContentVersion)
			f.Initial.Lumi, f.Initial.Echo, f.Initial.Or = defaults.Lumi, defaults.Echo, defaults.Or
		}
		for _, scenario := range f.Success {
			doc := NewDoc(f.Initial)
			var states []Snapshot
			for _, cmd := range scenario.Commands {
				if _, err := engine.Apply(&doc, cmd, f.CompletedAt); err != nil {
					t.Fatalf("%s %+v: %v", npc, cmd, err)
				}
				states = append(states, cloneDoc(doc).Snapshot)
			}
			out[npc] = append(out[npc], states)
		}
	}
	// One snapshot per line keeps diffs readable.
	var buf bytes.Buffer
	buf.WriteString("{\n")
	for i, npc := range simNPCs {
		buf.WriteString(`  "` + npc + `": [`)
		for j, states := range out[npc] {
			if j > 0 {
				buf.WriteString(",")
			}
			buf.WriteString("\n    [")
			for k, s := range states {
				raw, _ := json.Marshal(s)
				if k > 0 {
					buf.WriteString(",")
				}
				buf.WriteString("\n      ")
				buf.Write(raw)
			}
			buf.WriteString("\n    ]")
		}
		buf.WriteString("\n  ]")
		if i < len(simNPCs)-1 {
			buf.WriteString(",")
		}
		buf.WriteString("\n")
	}
	buf.WriteString("}\n")
	if os.Getenv("ABRAXAS_UPDATE_REPLAY") == "1" {
		if err := os.WriteFile(path, buf.Bytes(), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	got, err := os.ReadFile(path)
	if err != nil || strings.ReplaceAll(string(got), "\r\n", "\n") != buf.String() {
		t.Fatalf("%s is stale; regenerate it with ABRAXAS_UPDATE_REPLAY=1 (%v)", path, err)
	}
}
