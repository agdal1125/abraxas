package play

import (
	"encoding/json"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/agdal1125/abraxas/server/internal/scoring"
)

// The play invariants. Every simulated, replayed or fuzzed step runs
// checkInvariants on the (before, after) pair.
//
// Duplication: an answer, an errand reward, a carried object, a puzzle piece,
// a festival companion and a result each exist at most once.
// Monotonic progress: saved answers, deliveries, placements, completions,
// affinity and the result never go back.
// Liveness: from every reachable state the play can still reach the result
// (TestEveryReachableErrandStateCanFinish proves it per errand by search).

var segments = []string{"prologue", "hub", "ep_lumi", "ep_moka", "ep_echo", "ep_or", "interlude_1", "interlude_2", "interlude_3", "festival", "gate", "confession", "result"}

func (r *simRun) checkInvariants(before, after *Doc, cmd Command, accepted bool) error {
	if !accepted {
		a, _ := json.Marshal(before)
		b, _ := json.Marshal(after)
		if string(a) != string(b) {
			return fmt.Errorf("rejected %+v changed the document", cmd)
		}
		return nil
	}
	b, s := &before.Snapshot, &after.Snapshot
	if s.Revision != b.Revision+1 {
		return fmt.Errorf("revision %d -> %d", b.Revision, s.Revision)
	}
	if !slices.Contains(segments, s.Segment) {
		return fmt.Errorf("unknown segment %q", s.Segment)
	}

	// Answers: append-only, one per choice command, unique, known, a or b.
	if len(s.Answers) < len(b.Answers) || !reflect.DeepEqual(s.Answers[:len(b.Answers)], b.Answers) {
		return fmt.Errorf("%+v rewrote saved answers", cmd)
	}
	switch added := len(s.Answers) - len(b.Answers); {
	case added > 1:
		return fmt.Errorf("%+v saved %d answers", cmd, added)
	case added == 1 && (cmd.Kind != "choice" || s.Answers[len(s.Answers)-1] != scoring.Answer{ID: cmd.ItemID, Pick: cmd.Pick}):
		return fmt.Errorf("%+v saved a different answer %+v", cmd, s.Answers[len(s.Answers)-1])
	case added == 0 && cmd.Kind == "choice":
		return fmt.Errorf("accepted choice %+v saved nothing", cmd)
	}
	seen := map[string]bool{}
	for _, a := range s.Answers {
		if seen[a.ID] || !r.content.itemSet[a.ID] || (a.Pick != "a" && a.Pick != "b") {
			return fmt.Errorf("bad answer log entry %+v", a)
		}
		seen[a.ID] = true
	}

	// Objects: one carried at most across every errand; delivered objects stay delivered.
	carried := 0
	if s.Moka.Basket == "player" {
		carried++
	}
	if b.Moka.Basket == "delivered" && s.Moka.Basket != "delivered" {
		return fmt.Errorf("moka basket left delivered")
	}
	residents := map[string][2]*ResidentState{"lumi": {&b.Lumi, &s.Lumi}, "echo": {&b.Echo, &s.Echo}, "or": {&b.Or, &s.Or}}
	for npc, pair := range residents {
		old, cur := pair[0], pair[1]
		for object, loc := range cur.Objects {
			if loc != "source" && loc != "player" && loc != "delivered" && loc != npc+"-rest" {
				return fmt.Errorf("%s %s at %q", npc, object, loc)
			}
			if loc == "player" {
				carried++
			}
			if old.Objects[object] == "delivered" && loc != "delivered" {
				return fmt.Errorf("%s %s left delivered", npc, object)
			}
		}
		if err := checkPlacements(npc, old.Placements, cur.Placements, r.content); err != nil {
			return err
		}
	}
	if err := checkPlacements("moka", b.Moka.Placements, s.Moka.Placements, r.content); err != nil {
		return err
	}
	if carried > 1 {
		return fmt.Errorf("%+v left %d objects carried", cmd, carried)
	}

	// Completions: unique, append-only, mirrored by the reward list and the event.
	if len(s.CompletedEpisodes) < len(b.CompletedEpisodes) || !reflect.DeepEqual(s.CompletedEpisodes[:len(b.CompletedEpisodes)], b.CompletedEpisodes) {
		return fmt.Errorf("completed episodes rewritten")
	}
	if !reflect.DeepEqual(nonNil(s.CompletedEpisodes), nonNil(after.CompletedErrands)) {
		return fmt.Errorf("completed episodes %v but rewarded errands %v", s.CompletedEpisodes, after.CompletedErrands)
	}
	done := map[string]bool{}
	for _, npc := range s.CompletedEpisodes {
		if done[npc] || !slices.Contains(simNPCs, npc) || !after.Events[npc+"-errand-completed"] {
			return fmt.Errorf("bad completion list %v", s.CompletedEpisodes)
		}
		done[npc] = true
	}
	if npc, ok := strings.CutPrefix(s.Segment, "ep_"); ok && done[npc] {
		return fmt.Errorf("inside the finished %s episode", npc)
	}
	if len(s.CompletedEpisodes) > len(b.CompletedEpisodes) && carried > 0 {
		return fmt.Errorf("an errand finished while an object was still carried")
	}

	// Ending: the companion, the confession and the result are set once and kept.
	if b.FestivalCompanion != nil && (s.FestivalCompanion == nil || *s.FestivalCompanion != *b.FestivalCompanion) {
		return fmt.Errorf("festival companion changed")
	}
	if b.Result != nil && !reflect.DeepEqual(b.Result, s.Result) {
		return fmt.Errorf("result changed after it was shown")
	}
	if (s.Segment == "result") != (s.Result != nil) || (s.Result != nil) != (s.Confession != nil) || !reflect.DeepEqual(s.Result, after.FirstResult) {
		return fmt.Errorf("result, confession and segment disagree: %s", describe(*after))
	}
	if s.Segment == "result" && (len(s.Answers) != len(r.content.itemSet) || len(s.CompletedEpisodes) != 4) {
		return fmt.Errorf("result with %d answers and %d errands", len(s.Answers), len(s.CompletedEpisodes))
	}

	// Affinity, the play's only currency: stays in range, never falls, and one command earns at most one reward.
	return r.checkAffinity(before, after, cmd)
}

func nonNil(v []string) []string {
	if v == nil {
		return []string{}
	}
	return v
}

func checkPlacements(npc string, old, cur map[string]string, c simContent) error {
	used := map[string]bool{}
	for slot, piece := range cur {
		if c.slots[npc][slot] == "" || c.slots[npc][slot] != c.pieces[npc][piece] || used[piece] {
			return fmt.Errorf("%s placement %s=%s", npc, slot, piece)
		}
		used[piece] = true
	}
	for slot, piece := range old {
		if cur[slot] != piece {
			return fmt.Errorf("%s placement %s removed", npc, slot)
		}
	}
	return nil
}

func (r *simRun) checkAffinity(before, after *Doc, cmd Command) error {
	progress := func(d *Doc) (map[string]int, error) {
		p, err := r.engine.data.Progress(scoring.Input{PlayID: d.Snapshot.PlayID, Log: d.Snapshot.Answers, CompletedErrands: d.CompletedErrands})
		if err != nil {
			return nil, err
		}
		out := map[string]int{}
		for id, npc := range p.NPCs {
			out[id] = npc.Affinity
		}
		return out, nil
	}
	old, err := progress(before)
	if err != nil {
		return err
	}
	cur, err := progress(after)
	if err != nil {
		return fmt.Errorf("progress after %+v: %w", cmd, err)
	}
	rules := r.engine.data.Rules
	limit := max(rules.AffinityGain, rules.AffinityThinkingGain) + rules.ErrandAffinityGain
	total := 0
	for id, value := range cur {
		if value < rules.AffinityMin || value > rules.AffinityMax || value < old[id] {
			return fmt.Errorf("%s affinity %d -> %d", id, old[id], value)
		}
		total += value - old[id]
	}
	if total > limit {
		return fmt.Errorf("%+v earned %d affinity at once", cmd, total)
	}
	return nil
}

// solve plays forward from doc, always taking the first accepted proposal
// that is not a rest pickup or set-down, and reports whether it reaches the result.
func (r *simRun) solve(doc Doc) bool {
	r.check, doc = nil, cloneDoc(doc)
	defer func() { r.check = r.checkInvariants }()
	for i := 0; i < 800 && doc.Snapshot.Segment != "result"; i++ {
		valid := r.valid(doc, r.content.proposals(doc.Snapshot))
		if len(valid) == 0 {
			return false
		}
		next := valid[0]
		for _, c := range valid {
			if !strings.HasSuffix(c.TargetID, "-rest") {
				next = c
				break
			}
		}
		if _, err := r.apply(&doc, next); err != nil {
			return false
		}
	}
	return doc.Snapshot.Segment == "result"
}

func TestInvariantsHoldOnNoisyPlays(t *testing.T) {
	r := newSimRun(t)
	for seed := int64(100); seed < 112; seed++ {
		rngDoc, trace, err := r.walk(seed, 4000, 0.35)
		if err != nil {
			t.Fatalf("seed %d: %v", seed, err)
		}
		if rngDoc.Snapshot.Segment != "result" {
			t.Fatalf("seed %d stopped after %d steps: %s", seed, len(trace.Steps), describe(rngDoc))
		}
	}
}

// Every few steps of random plays: the play can still finish, and the
// proposals the simulation draws from contain every command the engine would
// accept (so the searches below cover the whole state space).
func TestRandomPlayStatesStayFinishableAndProposalsAreComplete(t *testing.T) {
	r := newSimRun(t)
	for seed := int64(200); seed < 204; seed++ {
		_, trace, err := r.walk(seed, 4000, 0.1)
		if err != nil {
			t.Fatal(err)
		}
		doc := newSimDoc()
		for i, step := range trace.Steps {
			if i%15 == 0 {
				if !r.solve(doc) {
					t.Fatalf("seed %d step %d: softlock, the play cannot finish from %s", seed, i, describe(doc))
				}
				all, proposed := r.valid(doc, r.pool), r.valid(doc, r.content.proposals(doc.Snapshot))
				for _, c := range all {
					if !slices.Contains(proposed, c) {
						t.Fatalf("seed %d step %d: accepted %+v is not proposed at %s", seed, i, c, describe(doc))
					}
				}
			}
			if _, err := r.apply(&doc, step.Command); err != nil {
				t.Fatal(err)
			}
		}
	}
}

// Exhaustive search of every state an errand can reach from its start, with
// every accepted command. Each state keeps the invariants, has a next
// command, and can still complete the errand: no softlock exists inside an errand.
func TestEveryReachableErrandStateCanFinish(t *testing.T) {
	if testing.Short() {
		t.Skip("exhaustive search")
	}
	for _, npc := range simNPCs {
		t.Run(npc, func(t *testing.T) {
			t.Parallel()
			r := newSimRun(t)
			start := newSimDoc()
			for _, cmd := range r.content.items["prologue"] {
				r.mustApply(t, &start, Command{Kind: "choice", ItemID: cmd, Pick: "a"})
			}
			r.mustApply(t, &start, Command{Kind: "finish_segment"})
			r.mustApply(t, &start, Command{Kind: "open_episode", NPCID: npc})
			key := func(d Doc) string { s := d.Snapshot; s.Revision = 0; raw, _ := json.Marshal(s); return string(raw) }
			states := map[string]Doc{key(start): start}
			edges := map[string][]string{}
			queue := []Doc{start}
			finished := map[string]bool{}
			for len(queue) > 0 {
				doc := queue[0]
				queue = queue[1:]
				k := key(doc)
				if doc.Snapshot.Segment != "ep_"+npc {
					finished[k] = true
					continue
				}
				moved := false
				for _, cmd := range r.content.proposals(doc.Snapshot) {
					next := cloneDoc(doc)
					if _, err := r.engine.Apply(&next, cmd, simCompletedAt); err != nil {
						continue
					}
					moved = true
					nk := key(next)
					edges[k] = append(edges[k], nk)
					if _, ok := states[nk]; !ok {
						// Invariants are checked on the first edge into each state.
						next.Snapshot.Revision = doc.Snapshot.Revision + 1
						if err := r.checkInvariants(&doc, &next, cmd, true); err != nil {
							t.Fatalf("%s: %v", describe(doc), err)
						}
						next.Snapshot.Revision = 0 // the revision only counts steps; states are compared without it
						states[nk] = next
						queue = append(queue, next)
					}
				}
				if !moved {
					t.Fatalf("dead end: %s", describe(doc))
				}
			}
			// Walk the graph backwards from the finished states: every state must reach one.
			reaches := map[string]bool{}
			for k := range finished {
				reaches[k] = true
			}
			for changed := true; changed; {
				changed = false
				for from, tos := range edges {
					if reaches[from] {
						continue
					}
					for _, to := range tos {
						if reaches[to] {
							reaches[from], changed = true, true
							break
						}
					}
				}
			}
			for k, doc := range states {
				if !reaches[k] {
					t.Fatalf("softlock: errand cannot finish from %s", describe(doc))
				}
			}
			t.Logf("%s: %d reachable states, %d finished, all can finish", npc, len(states), len(finished))
		})
	}
}

func (r *simRun) mustApply(t *testing.T, doc *Doc, cmd Command) {
	t.Helper()
	if ok, err := r.apply(doc, cmd); !ok || err != nil {
		t.Fatalf("%+v: accepted=%v %v", cmd, ok, err)
	}
}
