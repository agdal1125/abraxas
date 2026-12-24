package main

import (
	"strings"
	"testing"
)

func TestStoreModeAllowsMemoryOnlyWithFakeAuth(t *testing.T) {
	for _, tc := range []struct {
		configured string
		fakeAuth   bool
		want       string // empty means startup must fail
	}{
		{"", true, "memory"},
		{"memory", true, "memory"},
		{"firestore", true, "firestore"},
		{"firestore", false, "firestore"},
		{"", false, ""},
		{"memory", false, ""},
		{"Firestore", false, ""},
		{"postgres", true, ""},
	} {
		got, err := storeMode(tc.configured, tc.fakeAuth)
		if got != tc.want || (err == nil) != (tc.want != "") {
			t.Errorf("storeMode(%q, %v) = %q, %v; want %q", tc.configured, tc.fakeAuth, got, err, tc.want)
		}
		if err != nil && !strings.Contains(err.Error(), "ABRAXAS_STORE") {
			t.Errorf("storeMode(%q, %v) error does not name the setting: %v", tc.configured, tc.fakeAuth, err)
		}
	}
}
