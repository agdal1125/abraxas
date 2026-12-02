package play

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"

	"github.com/agdal1125/abraxas/server/internal/scoring"
)

func TestEndingCommands(t *testing.T) {
	e, err := Load("../../../content", "v")
	if err != nil {
		t.Fatal(err)
	}
	d := NewDoc(NewSnapshot("play", "v"))
	d.Snapshot.Segment = "festival"
	for _, item := range e.items {
		d.Snapshot.Answers = append(d.Snapshot.Answers, scoring.Answer{ID: item.ID, Pick: "a"})
	}
	if _, err := e.Apply(&d, Command{Kind: "finish_segment"}, ""); err == nil {
		t.Fatal("festival finished without companion")
	}
	if _, err := e.Apply(&d, Command{Kind: "festival_companion", NPCID: "lumi"}, ""); err != nil {
		t.Fatal(err)
	}
	if _, err := e.Apply(&d, Command{Kind: "finish_segment"}, ""); err != nil {
		t.Fatal(err)
	}
	for _, item := range e.gates {
		d.Snapshot.Answers = append(d.Snapshot.Answers, scoring.Answer{ID: item.ID, Pick: "a"})
	}
	if _, err := e.Apply(&d, Command{Kind: "finish_segment"}, ""); err != nil || d.Snapshot.Segment != "confession" {
		t.Fatalf("gate: %v, %s", err, d.Snapshot.Segment)
	}
	if _, err := e.Apply(&d, Command{Kind: "confess", NPCID: "moka", IdealAura: "shelter", IdealBond: "horizon", Reason: "both"}, ""); err != nil {
		t.Fatal(err)
	}
	if d.Snapshot.Segment != "result" || d.Snapshot.Result == nil || d.FirstResult == nil {
		t.Fatal("result not saved")
	}
	want := Confession{NPCID: "moka", IdealAura: "shelter", IdealBond: "horizon", Reason: "both", Outcome: d.Snapshot.Confession.Outcome}
	if *d.Snapshot.Confession != want {
		t.Fatalf("confession: %+v", d.Snapshot.Confession)
	}
}

func goldenAnswers(t *testing.T, name string) []scoring.Answer {
	t.Helper()
	raw, err := os.ReadFile("../../../content/scoring/golden/" + name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	var golden scoring.Input
	if err := json.Unmarshal(raw, &golden); err != nil {
		t.Fatal(err)
	}
	return golden.Log
}

func confessionDoc(t *testing.T, golden string) Doc {
	t.Helper()
	d := NewDoc(NewSnapshot("play", "v"))
	d.Snapshot.Segment = "confession"
	companion := "lumi"
	d.Snapshot.FestivalCompanion = &companion
	d.Snapshot.Answers = goldenAnswers(t, golden)
	return d
}

func TestConfessionOutcomeFollowsTheSecondMirror(t *testing.T) {
	e, err := Load("../../../content", "v")
	if err != nil {
		t.Fatal(err)
	}
	// Resonant guardians of the golden logs are hand-calculated in golden/mirrors/resonance.json.
	for _, tc := range []struct{ golden, target, outcome, resonant, resonantType string }{
		{"positive", "lumi", "aligned", "lumi", "IHVC"},
		{"positive", "or", "crossed", "lumi", "IHVC"},
		{"negative", "echo", "aligned", "echo", "OLKG"},
		{"negative", "or", "crossed", "echo", "OLKG"},
		{"balanced", "echo", "aligned", "echo", "ILKC"},
		{"first", "moka", "crossed", "lumi", "OHVG"},
	} {
		d := confessionDoc(t, tc.golden)
		cmd := Command{Kind: "confess", NPCID: tc.target, IdealAura: "spark", IdealBond: "mirror", Reason: "drawn"}
		if _, err := e.Apply(&d, cmd, ""); err != nil {
			t.Fatal(err)
		}
		if d.Snapshot.Confession.Outcome != tc.outcome || d.Snapshot.Result.ResonantNPCID != tc.resonant || d.Snapshot.Result.ResonantType != tc.resonantType {
			t.Fatalf("%+v: %+v %+v", tc, d.Snapshot.Confession, d.Snapshot.Result)
		}
		before, _ := json.Marshal(d)
		if _, err := e.Apply(&d, cmd, ""); err == nil {
			t.Fatal("duplicate accepted")
		}
		after, _ := json.Marshal(d)
		if string(before) != string(after) {
			t.Fatal("duplicate changed state")
		}
	}
}

func TestIdealAnswersAreValidatedAndNeverScored(t *testing.T) {
	e, err := Load("../../../content", "v")
	if err != nil {
		t.Fatal(err)
	}
	for _, cmd := range []Command{
		{Kind: "confess", NPCID: "lumi", IdealBond: "mirror", Reason: "both"},
		{Kind: "confess", NPCID: "lumi", IdealAura: "shelter", Reason: "both"},
		{Kind: "confess", NPCID: "lumi", IdealAura: "mirror", IdealBond: "shelter", Reason: "both"},
		{Kind: "confess", NPCID: "lumi", IdealAura: "shelter", IdealBond: "mirror", Reason: "aligned"},
		{Kind: "confess", NPCID: "demi", IdealAura: "shelter", IdealBond: "mirror", Reason: "both"},
	} {
		d := confessionDoc(t, "first")
		if _, err := e.Apply(&d, cmd, ""); err == nil || d.Snapshot.Confession != nil || d.Snapshot.Result != nil {
			t.Fatalf("accepted %+v", cmd)
		}
	}
	var first *EndingResult
	for _, npc := range endingNPCs {
		for _, aura := range []string{"shelter", "spark"} {
			for _, bond := range []string{"mirror", "horizon"} {
				for _, reason := range []string{"similar", "drawn", "both", "unsure"} {
					d := confessionDoc(t, "first")
					if _, err := e.Apply(&d, Command{Kind: "confess", NPCID: npc, IdealAura: aura, IdealBond: bond, Reason: reason}, ""); err != nil {
						t.Fatal(err)
					}
					if first == nil {
						first = d.Snapshot.Result
					}
					if !reflect.DeepEqual(d.Snapshot.Result, first) {
						t.Fatalf("%s %s %s %s changed the result: %+v", npc, aura, bond, reason, d.Snapshot.Result)
					}
				}
			}
		}
	}
}

func TestResonantPartnerMatchesSharedFixture(t *testing.T) {
	e, err := Load("../../../content", "v")
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile("../../../content/scoring/golden/mirrors/resonance.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Cases []struct {
			Name          string         `json:"name"`
			S             scoring.Scores `json:"s"`
			Type          string         `json:"type"`
			ResonantNPCID string         `json:"resonantNpcId"`
			ResonantType  string         `json:"resonantType"`
		} `json:"cases"`
		Sweep struct {
			Values   []int  `json:"values"`
			Checksum uint32 `json:"checksum"`
		} `json:"sweep"`
	}
	if err := json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.Cases) == 0 || len(fixture.Sweep.Values) == 0 {
		t.Fatal("empty fixture")
	}
	for _, tc := range fixture.Cases {
		npc, typ := ResonantPartner(tc.S, tc.Type, e.data)
		if npc != tc.ResonantNPCID || typ != tc.ResonantType {
			t.Errorf("%s: got %s %s, want %s %s", tc.Name, npc, typ, tc.ResonantNPCID, tc.ResonantType)
		}
	}
	hash := uint32(2166136261)
	values := fixture.Sweep.Values
	for _, a := range values {
		for _, b := range values {
			for _, c := range values {
				for _, d := range values {
					for _, aux := range values {
						s := scoring.Scores{"A": a, "B": b, "C": c, "D": d, "E": aux}
						for mask := 0; mask < 16; mask++ {
							typ := ""
							for i, pair := range typeLetters {
								typ += string(pair[mask>>i&1])
							}
							npc, resonant := ResonantPartner(s, typ, e.data)
							for _, char := range []byte(npc + ":" + resonant) {
								hash = (hash ^ uint32(char)) * 16777619
							}
						}
					}
				}
			}
		}
	}
	if hash != fixture.Sweep.Checksum {
		t.Fatalf("sweep checksum %d, fixture has %d", hash, fixture.Sweep.Checksum)
	}
}
