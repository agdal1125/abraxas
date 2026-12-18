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

func TestMemoryReplay(t *testing.T) {
	testReplay(t, NewMemory())
}

func testReplay(t *testing.T, s Store) {
	t.Helper()
	ctx := context.Background()
	doc := play.NewDoc(play.NewSnapshot("id", "version"))
	if _, _, err := s.Create(ctx, "owner", "first", doc); err != nil {
		t.Fatal(err)
	}
	if _, created, err := s.Create(ctx, "owner", "second", doc); err != nil || created {
		t.Fatal(created, err)
	}
	complete := func(d *play.Doc) error {
		d.Snapshot.Segment = "result"
		d.Snapshot.Revision++
		d.Snapshot.Result = &play.EndingResult{Type: "OHVG"}
		d.FirstResult = d.Snapshot.Result
		return nil
	}
	if _, err := s.Update(ctx, "owner", "id", complete); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Create(ctx, "owner", "second", doc); err != nil {
		t.Fatalf("retry: %v", err)
	}
	next := play.NewDoc(play.NewSnapshot("new-id", "version"))
	d, created, err := s.Create(ctx, "owner", "new", next)
	if err != nil || !created || !d.Snapshot.Replay || d.Snapshot.PlayID != "new-id" || d.Snapshot.Segment != "prologue" ||
		d.Snapshot.Revision != 0 || d.Snapshot.Result != nil || d.FirstResult == nil || d.FirstResult.Type != "OHVG" {
		t.Fatalf("new replay: created=%t id=%s err=%v", created, d.Snapshot.PlayID, err)
	}
	for key, want := range map[string]string{"first": "id", "second": "id", "new": "new-id", "other-tab": "new-id"} {
		retry, created, err := s.Create(ctx, "owner", key, play.NewDoc(play.NewSnapshot("unused", "version")))
		if err != nil || created || retry.Snapshot.PlayID != want {
			t.Fatalf("%s: created=%t id=%s err=%v", key, created, retry.Snapshot.PlayID, err)
		}
	}
	if _, err := s.Update(ctx, "owner", "new-id", func(d *play.Doc) error {
		d.Snapshot.Segment = "result"
		d.Snapshot.Result = &play.EndingResult{Type: "ILKC"}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	third, created, err := s.Create(ctx, "owner", "third", play.NewDoc(play.NewSnapshot("third-id", "version")))
	if err != nil || !created || third.FirstResult == nil || third.FirstResult.Type != "OHVG" {
		t.Fatalf("lost original result: %v %+v", err, third)
	}
}
