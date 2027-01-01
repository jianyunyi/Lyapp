package httpapi_test

import (
	"bytes"
	"log"
	"net/http/httptest"
	"strings"
	"testing"

	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func TestJourneyEventsUseTraceAndResourceWithoutPrivateInput(t *testing.T) {
	var logs bytes.Buffer
	old := log.Writer()
	log.SetOutput(&logs)
	t.Cleanup(func() { log.SetOutput(old) })
	handler := httpapi.NewServer(store.NewMemoryStore()).Handler()
	for _, step := range []struct{ method, path, body, event string }{
		{"GET", "/api/v1/destinations?query=京都", "", "destination_search"},
		{"GET", "/api/v1/destinations/dest_kyoto", "", "destination_view"},
		{"POST", "/api/v1/trips", `{"title":"私密标题","destination_id":"dest_kyoto"}`, "trip_created"},
	} {
		logs.Reset()
		req := httptest.NewRequest(step.method, step.path, strings.NewReader(step.body))
		req.Header.Set("X-Trace-Id", "journey-pc-001")
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code >= 300 || rec.Header().Get("X-Trace-Id") != "journey-pc-001" {
			t.Fatalf("unexpected response: %d %s", rec.Code, rec.Body)
		}
		prefix := `trace_id=journey-pc-001 event=` + step.event + ` resource_id="`
		if !strings.Contains(logs.String(), prefix) || strings.Contains(logs.String(), prefix+`"`) ||
			strings.Contains(logs.String(), "私密标题") || strings.Contains(logs.String(), "query=") {
			t.Fatalf("unexpected log: %s", logs.String())
		}
	}
}
