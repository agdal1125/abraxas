package play

import "github.com/agdal1125/abraxas/server/internal/scoring"

type Confession struct {
	NPCID     string `json:"npcId"`
	IdealAura string `json:"idealAura"`
	IdealBond string `json:"idealBond"`
	Reason    string `json:"reason"`
	Outcome   string `json:"outcome"`
}
type EndingResult struct {
	Type          string            `json:"type"`
	Modifier      string            `json:"modifier"`
	ResonantNPCID string            `json:"resonantNpcId"`
	ResonantType  string            `json:"resonantType"`
	NPCTypes      map[string]string `json:"npcTypes"`
}

var (
	// The order is the last tie-break of the second mirror.
	endingNPCs  = []string{"lumi", "moka", "echo", "or"}
	mainAxes    = []string{"A", "B", "C", "D"}
	typeLetters = []string{"OI", "HL", "VK", "GC"}
)

func pole(value int) int {
	if value >= 0 {
		return 1
	}
	return -1
}

// ResonantPartner derives the second mirror from the final scores and type that
// scoring.Score returned. resonantPartner in client/src/core/reflection.ts must
// return the same pair for every input; content/scoring/golden/mirrors pins both.
func ResonantPartner(s scoring.Scores, typ string, data scoring.Data) (npcID, resonantType string) {
	r := data.Rules
	best, bestTheme := 0, 0
	for _, id := range endingNPCs {
		for _, npc := range data.NPCs {
			if npc.ID != id {
				continue
			}
			resonance := r.ResonanceAuxWeight * s["E"] * pole(npc.Start["E"])
			theme := 0
			for _, axis := range mainAxes {
				aligned := s[axis] * pole(npc.Start[axis])
				weight := r.ResonanceMainWeight
				if contains(npc.ThemeAxes, axis) {
					weight = r.ResonanceThemeWeight
					theme += aligned
				}
				resonance += weight * aligned
			}
			if npcID == "" || resonance > best || (resonance == best && theme > bestTheme) {
				npcID, best, bestTheme = id, resonance, theme
			}
		}
	}
	// B and C keep the player's pole. A and D take the opposite pole once the score is strong.
	letters := []byte(typ)
	for _, index := range []int{0, 3} {
		value := s[mainAxes[index]]
		if max(value, -value) < r.ResonanceContrastThreshold {
			continue
		}
		pair := typeLetters[index]
		if letters[index] == pair[0] {
			letters[index] = pair[1]
		} else {
			letters[index] = pair[0]
		}
	}
	return npcID, string(letters)
}

func (e *Engine) ending(doc *Doc, cmd Command) error {
	s := &doc.Snapshot
	if !contains(endingNPCs, cmd.NPCID) {
		return ErrTransition
	}
	if cmd.Kind == "festival_companion" {
		if s.Segment != "festival" || e.nextItem(s) != "" || s.FestivalCompanion != nil || doc.Events["festival-companion-selected"] {
			return ErrTransition
		}
		s.FestivalCompanion = &cmd.NPCID
		if doc.Events == nil {
			doc.Events = map[string]bool{}
		}
		doc.Events["festival-companion-selected"] = true
		return nil
	}
	if s.Segment != "confession" || s.FestivalCompanion == nil || s.Confession != nil || s.Result != nil {
		return ErrTransition
	}
	if !contains([]string{"shelter", "spark"}, cmd.IdealAura) || !contains([]string{"mirror", "horizon"}, cmd.IdealBond) || !contains([]string{"similar", "drawn", "both", "unsure"}, cmd.Reason) {
		return ErrTransition
	}
	// The ideal answers are stored but never scored: the result comes from the 42 saved answers only.
	result, err := e.data.Score(scoring.Input{PlayID: s.PlayID, Log: s.Answers, CompletedErrands: doc.CompletedErrands})
	if err != nil {
		return err
	}
	resonantNPC, resonantType := ResonantPartner(result.S, result.Type, e.data)
	outcome := "crossed"
	if cmd.NPCID == resonantNPC {
		outcome = "aligned"
	}
	ending := &EndingResult{Type: result.Type, Modifier: result.Modifier, ResonantNPCID: resonantNPC, ResonantType: resonantType, NPCTypes: map[string]string{}}
	for id, npc := range result.NPCs {
		typ := ""
		for i, axis := range mainAxes {
			if npc.S[axis] >= 0 {
				typ += typeLetters[i][:1]
			} else {
				typ += typeLetters[i][1:]
			}
		}
		ending.NPCTypes[id] = typ
	}
	s.Confession = &Confession{NPCID: cmd.NPCID, IdealAura: cmd.IdealAura, IdealBond: cmd.IdealBond, Reason: cmd.Reason, Outcome: outcome}
	s.Result = ending
	if doc.FirstResult == nil {
		doc.FirstResult = ending
	}
	s.Segment = "result"
	return nil
}
