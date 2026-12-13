package store

import (
	"context"
	"sync"
	"testing"

	"github.com/agdal1125/abraxas/server/internal/play"
)

func TestAtomicUpdate(t *testing.T) {
	s := NewMemory()
	ctx := context.Background()
	_, _, err := s.Create(ctx, "owner", "key", play.NewDoc(play.NewSnapshot("id", "version")))
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	var mu sync.Mutex
	success := 0
	for range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := s.Update(ctx, "owner", "id", func(d *play.Doc) error {
				if d.Snapshot.Revision != 0 {
					return ErrConflict
				}
				d.Snapshot.Revision++
				return nil
			})
			if err == nil {
				mu.Lock()
				success++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if success != 1 {
		t.Fatalf("successful updates: %d", success)
	}
	if _, err = s.Get(ctx, "other", "id"); err != ErrNotFound {
		t.Fatalf("other owner: %v", err)
	}
}

func TestCreateRetryAfterCompletion(t *testing.T) {
	ctx := context.Background()
	s := NewMemory()
	doc := play.NewDoc(play.NewSnapshot("id", "version"))
	if _, _, err := s.Create(ctx, "owner", "first", doc); err != nil {
		t.Fatal(err)
	}
	if _, created, err := s.Create(ctx, "owner", "second", doc); err != nil || created {
		t.Fatal(created, err)
	}
	if _, err := s.Update(ctx, "owner", "id", func(d *play.Doc) error { d.Snapshot.Segment = "result"; return nil }); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Create(ctx, "owner", "second", doc); err != nil {
		t.Fatalf("retry: %v", err)
	}
	if _, _, err := s.Create(ctx, "owner", "new", doc); err != ErrReplay {
		t.Fatalf("new replay: %v", err)
	}
}

func playAgainContract(t *testing.T, s Store, uid string) {
	t.Helper()
	ctx := context.Background()
	create := func(key, id, prior string) (play.Doc, bool, error) {
		doc := play.NewDoc(play.NewSnapshot(id, "version"))
		doc.ReplayOf = prior
		return s.Create(ctx, uid, key, doc)
	}
	finish := func(id string) {
		if _, err := s.Update(ctx, uid, id, func(d *play.Doc) error {
			d.Snapshot.Segment = "result"
			d.Snapshot.Confession = &play.Confession{}
			d.Snapshot.Result = &play.EndingResult{}
			d.FirstResult = d.Snapshot.Result
			return nil
		}); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := create("orphan", "fake", "first"); err != ErrReplay {
		t.Fatalf("missing parent: %v", err)
	}
	if _, ok, err := create("k1", "first", ""); !ok || err != nil {
		t.Fatal(ok, err)
	}
	if _, _, err := create("early", "fake", "first"); err != ErrReplay {
		t.Fatalf("incomplete: %v", err)
	}
	finish("first")
	second, ok, err := create("k2", "second", "first")
	if err != nil || !ok || second.Snapshot.FirstPlayID != "first" || second.Snapshot.Result != nil || second.FirstResult != nil || len(second.Snapshot.Answers) > 0 || second.Snapshot.Segment != "prologue" {
		t.Fatalf("second: %v %v %+v", err, ok, second)
	}
	if d, newRun, err := create("k2", "unused", "first"); err != nil || newRun || d.Snapshot.PlayID != "second" {
		t.Fatal("lost response", err)
	}
	if _, _, err := create("k1", "unused", ""); err != ErrReplay {
		t.Fatal("old key reused", err)
	}
	if _, _, err := create("late", "unused", "first"); err != ErrReplay {
		t.Fatal("duplicate tap", err)
	}
	finish("second")
	if _, _, err := create("k2", "unused", "second"); err != ErrReplay {
		t.Fatal("reused key for a different replay", err)
	}
	if d, ok, err := create("k3", "third", "second"); err != nil || !ok || d.Snapshot.FirstPlayID != "first" {
		t.Fatal("first pointer", err)
	}
	if d, err := s.Get(ctx, uid, "first"); err != nil || d.FirstResult == nil || d.Snapshot.FirstPlayID != "" {
		t.Fatal("overwrote first", err)
	}
	if d, err := s.Current(ctx, uid); err != nil || d.Snapshot.PlayID != "third" {
		t.Fatal("current pointer", err)
	}
}

func TestPlayAgainPreservesFirst(t *testing.T) {
	playAgainContract(t, NewMemory(), "a")
}

func TestOnlyOneReplayCanAdvance(t *testing.T) {
	ctx := context.Background()
	s := NewMemory()
	d := play.NewDoc(play.NewSnapshot("prev", "v"))
	d.Snapshot.Segment = "result"
	d.Snapshot.Confession, d.Snapshot.Result = &play.Confession{}, &play.EndingResult{}
	if _, _, err := s.Create(ctx, "me", "origin", d); err != nil {
		t.Fatal(err)
	}
	win := make(chan bool, 2)
	for _, id := range []string{"red", "blue"} {
		go func(id string) {
			fresh := play.NewDoc(play.NewSnapshot(id, "v"))
			fresh.ReplayOf = "prev"
			_, made, err := s.Create(ctx, "me", id, fresh)
			if err != nil && err != ErrReplay {
				t.Error(err)
			}
			win <- made
		}(id)
	}
	if <-win == <-win {
		t.Fatal("expected one winning request")
	}
}
