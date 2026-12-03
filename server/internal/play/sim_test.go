package play

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
)

// Headless simulation of a whole play against the authoritative engine.
// Commands are proposed from the content files only (never from engine
// internals), so the engine stays the sole judge of what is accepted.

const simCompletedAt = "2026-11-02T00:00:00Z"

var simNPCs = []string{"lumi", "moka", "echo", "or"}
var simTargetKinds = []string{"pickup", "set_down", "deliver", "act", "talk", "complete"}

type simContent struct {
	items      map[string][]string // segment -> item ids in order
	itemSet    map[string]bool
	targets    map[string][]string // npc -> every target id its errand mentions
	allTargets []string
	pieces     map[string]map[string]string // npc -> piece -> shape (moka: bread)
	slots      map[string]map[string]string
}

func loadSimContent(t testing.TB, root string) simContent {
	t.Helper()
	c := simContent{items: map[string][]string{}, itemSet: map[string]bool{}, targets: map[string][]string{}, pieces: map[string]map[string]string{}, slots: map[string]map[string]string{}}
	var items struct {
		Items       []item `json:"items"`
		Tiebreakers []item `json:"tiebreakers"`
	}
	readSimJSON(t, filepath.Join(root, "scoring", "items.json"), &items)
	for _, i := range items.Items {
		c.items[i.Segment] = append(c.items[i.Segment], i.ID)
		c.itemSet[i.ID] = true
	}
	for _, i := range items.Tiebreakers {
		c.items["gate"] = append(c.items["gate"], i.ID)
		c.itemSet[i.ID] = true
	}
	all := map[string]bool{}
	for _, npc := range simNPCs {
		var q struct {
			Bread  map[string]string `json:"bread"`
			Pieces map[string]string `json:"pieces"`
			Slots  map[string]string `json:"slots"`
			Phases map[string]json.RawMessage
		}
		readSimJSON(t, filepath.Join(root, "quests", npc+"-errand.json"), &q)
		found := map[string]bool{npc + "-rest": true, map[string]string{"lumi": "A", "moka": "B", "echo": "C", "or": "D"}[npc]: true}
		if npc == "moka" {
			found["moka-workshop-dropoff"] = true
			c.pieces[npc] = q.Bread
		} else {
			c.pieces[npc] = q.Pieces
		}
		c.slots[npc] = q.Slots
		for _, raw := range q.Phases {
			collectSimStrings(raw, found)
		}
		for id := range found {
			if !strings.Contains(id, ".") { // skip objective keys
				c.targets[npc] = append(c.targets[npc], id)
				all[id] = true
			}
		}
		sort.Strings(c.targets[npc])
	}
	for id := range all {
		c.allTargets = append(c.allTargets, id)
	}
	sort.Strings(c.allTargets)
	return c
}

func readSimJSON(t testing.TB, path string, v any) {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(raw, v); err != nil {
		t.Fatal(err)
	}
}

// collectSimStrings gathers target ids from a phase entry, whatever its shape.
func collectSimStrings(raw json.RawMessage, out map[string]bool) {
	var v any
	if json.Unmarshal(raw, &v) != nil {
		return
	}
	var walk func(any, string)
	walk = func(v any, key string) {
		switch x := v.(type) {
		case string:
			if key != "objectiveKey" && key != "itemId" && key != "resumePointId" {
				out[x] = true
			}
		case []any:
			for _, e := range x {
				walk(e, key)
			}
		case map[string]any:
			for k, e := range x {
				walk(e, k)
			}
		}
	}
	walk(v, "")
}

// pool is every syntactically valid command the content can produce; most are invalid in any given state.
func (c simContent) pool() []Command {
	var out []Command
	for _, npc := range simNPCs {
		out = append(out, Command{Kind: "open_episode", NPCID: npc}, Command{Kind: "festival_companion", NPCID: npc})
		for _, aura := range []string{"shelter", "spark"} {
			for _, bond := range []string{"mirror", "horizon"} {
				for _, reason := range []string{"similar", "drawn", "both", "unsure"} {
					out = append(out, Command{Kind: "confess", NPCID: npc, IdealAura: aura, IdealBond: bond, Reason: reason})
				}
			}
		}
		out = append(out, c.puzzle(npc)...)
	}
	segments := make([]string, 0, len(c.items))
	for s := range c.items {
		segments = append(segments, s)
	}
	sort.Strings(segments)
	for _, s := range segments {
		for _, id := range c.items[s] {
			out = append(out, Command{Kind: "choice", ItemID: id, Pick: "a"}, Command{Kind: "choice", ItemID: id, Pick: "b"})
		}
	}
	for _, kind := range simTargetKinds {
		for _, target := range c.allTargets {
			out = append(out, Command{Kind: kind, TargetID: target})
		}
	}
	return append(out, Command{Kind: "auto_arrange"}, Command{Kind: "finish_segment"})
}

func (c simContent) puzzle(npc string) []Command {
	var out []Command
	pieces, slots := sortedKeys(c.pieces[npc]), sortedKeys(c.slots[npc])
	for _, p := range pieces {
		for _, s := range slots {
			if npc == "moka" {
				out = append(out, Command{Kind: "place", BreadID: p, SlotID: s})
			} else {
				out = append(out, Command{Kind: "place_piece", PieceID: p, SlotID: s})
			}
		}
	}
	return out
}

func sortedKeys[V any](m map[string]V) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// proposals narrows the pool to commands that mention the current segment's content.
func (c simContent) proposals(s Snapshot) []Command {
	var out []Command
	npcs := simNPCs
	if strings.HasPrefix(s.Segment, "ep_") {
		npcs = []string{strings.TrimPrefix(s.Segment, "ep_")}
	}
	for _, id := range c.items[s.Segment] {
		out = append(out, Command{Kind: "choice", ItemID: id, Pick: "a"}, Command{Kind: "choice", ItemID: id, Pick: "b"})
	}
	switch s.Segment {
	case "hub":
		for _, npc := range simNPCs {
			out = append(out, Command{Kind: "open_episode", NPCID: npc})
		}
	case "festival":
		for _, npc := range simNPCs {
			out = append(out, Command{Kind: "festival_companion", NPCID: npc})
		}
	case "confession":
		for _, npc := range simNPCs {
			out = append(out, Command{Kind: "confess", NPCID: npc, IdealAura: "shelter", IdealBond: "mirror", Reason: "similar"}, Command{Kind: "confess", NPCID: npc, IdealAura: "spark", IdealBond: "horizon", Reason: "unsure"})
		}
	}
	if strings.HasPrefix(s.Segment, "ep_") || s.Segment == "hub" {
		for _, npc := range npcs {
			for _, kind := range simTargetKinds {
				for _, target := range c.targets[npc] {
					out = append(out, Command{Kind: kind, TargetID: target})
				}
			}
			out = append(out, c.puzzle(npc)...)
		}
		out = append(out, Command{Kind: "auto_arrange"})
	}
	return append(out, Command{Kind: "finish_segment"})
}

type simStep struct {
	Command  Command `json:"command"`
	Accepted bool    `json:"accepted"`
}

type simTrace struct {
	Seed  int64     `json:"seed"`
	Steps []simStep `json:"steps"`
}

type simRun struct {
	t       testing.TB
	engine  *Engine
	content simContent
	pool    []Command
	check   func(before, after *Doc, cmd Command, accepted bool) error
}

func newSimRun(t testing.TB) *simRun {
	t.Helper()
	engine, err := Load("../../../content", "fixture-version")
	if err != nil {
		t.Fatal(err)
	}
	c := loadSimContent(t, "../../../content")
	return &simRun{t: t, engine: engine, content: c, pool: c.pool(), check: checkInvariants}
}

func newSimDoc() Doc { return NewDoc(NewSnapshot("sim-play", "fixture-version")) }

func cloneDoc(d Doc) Doc {
	raw, _ := json.Marshal(d)
	var c Doc
	_ = json.Unmarshal(raw, &c)
	return c
}

// apply runs one command, then the invariant check on the before/after pair.
func (r *simRun) apply(doc *Doc, cmd Command) (bool, error) {
	before := cloneDoc(*doc)
	_, err := r.engine.Apply(doc, cmd, simCompletedAt)
	accepted := err == nil
	if accepted {
		doc.Snapshot.Revision++ // the HTTP layer owns the revision; the simulation mirrors it
	}
	if r.check != nil {
		if ierr := r.check(&before, doc, cmd, accepted); ierr != nil {
			return accepted, ierr
		}
	}
	return accepted, nil
}

func (r *simRun) valid(doc Doc, cmds []Command) []Command {
	var out []Command
	for _, cmd := range cmds {
		probe := doc
		probe = cloneDoc(doc)
		if _, err := r.engine.Apply(&probe, cmd, simCompletedAt); err == nil {
			out = append(out, cmd)
		}
	}
	return out
}

// walk plays one seeded run: mostly accepted moves, with random noise from the whole pool.
// Rest pickups and set-downs are rare so the walk keeps moving forward.
func (r *simRun) walk(seed int64, maxSteps int, noise float64) (Doc, simTrace, error) {
	rng := rand.New(rand.NewSource(seed))
	doc := newSimDoc()
	trace := simTrace{Seed: seed}
	for len(trace.Steps) < maxSteps && doc.Snapshot.Segment != "result" {
		var cmd Command
		if rng.Float64() < noise {
			cmd = r.pool[rng.Intn(len(r.pool))]
		} else {
			valid := r.valid(doc, r.content.proposals(doc.Snapshot))
			if len(valid) == 0 {
				return doc, trace, fmt.Errorf("softlock at %s: no proposal accepted", describe(doc))
			}
			var forward []Command
			for _, c := range valid {
				if !(strings.HasSuffix(c.TargetID, "-rest") && (c.Kind == "pickup" || c.Kind == "set_down")) {
					forward = append(forward, c)
				}
			}
			if len(forward) > 0 && rng.Float64() < 0.9 {
				valid = forward
			}
			cmd = valid[rng.Intn(len(valid))]
		}
		accepted, err := r.apply(&doc, cmd)
		trace.Steps = append(trace.Steps, simStep{cmd, accepted})
		if err != nil {
			return doc, trace, fmt.Errorf("step %d %+v: %w", len(trace.Steps), cmd, err)
		}
	}
	return doc, trace, nil
}

// replay applies a recorded trace and fails if any accept/reject decision differs.
func (r *simRun) replay(trace simTrace) (Doc, error) {
	doc := newSimDoc()
	for i, step := range trace.Steps {
		accepted, err := r.apply(&doc, step.Command)
		if err != nil {
			return doc, fmt.Errorf("step %d %+v: %w", i+1, step.Command, err)
		}
		if accepted != step.Accepted {
			return doc, fmt.Errorf("step %d %+v: accepted=%v, recorded %v", i+1, step.Command, accepted, step.Accepted)
		}
	}
	return doc, nil
}

func describe(d Doc) string {
	s := d.Snapshot
	return fmt.Sprintf("segment=%s moka=%s/%s lumi=%s echo=%s or=%s answers=%d completed=%v", s.Segment, s.Moka.Phase, s.Moka.Basket, s.Lumi.Phase, s.Echo.Phase, s.Or.Phase, len(s.Answers), s.CompletedEpisodes)
}
