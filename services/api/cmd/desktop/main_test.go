package main

import (
	"bufio"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestDesktopReadyAndParentLifetime(t *testing.T) {
	t.Setenv("TRAVELVERSE_API_ADDR", "0.0.0.0:8080")
	t.Setenv("TRAVELVERSE_ENV", "production")
	t.Setenv("DATABASE_URL", "unused")
	t.Setenv("REDIS_URL", "unused")
	t.Setenv("GEOAPIFY_API_KEY", "unused")
	input, parent := io.Pipe()
	defer parent.Close()
	output, ready := io.Pipe()
	defer output.Close()
	done := make(chan error, 1)
	go func() {
		done <- run(input, ready)
		ready.Close()
	}()
	signal := make(chan string, 1)
	go func() {
		line, _ := bufio.NewReader(output).ReadString('\n')
		signal <- strings.TrimSpace(line)
	}()
	var addr string
	select {
	case addr = <-signal:
	case <-time.After(5 * time.Second):
		t.Fatal("no ready signal")
	}
	host, port, err := net.SplitHostPort(addr)
	if err != nil || host != "127.0.0.1" || port == "0" || port == "" {
		t.Fatalf("unexpected address %q, err %v", addr, err)
	}
	client := &http.Client{Timeout: 3 * time.Second, Transport: &http.Transport{DisableKeepAlives: true}}
	for path, check := range map[string]func(map[string]any) bool{
		"health":       func(v map[string]any) bool { return v["status"] == "ok" && v["service"] == "travelverse-api" },
		"config/map":   func(v map[string]any) bool { return v["search_provider"] == "off" },
		"destinations": func(v map[string]any) bool { items, _ := v["items"].([]any); return len(items) >= 3 },
	} {
		resp, err := client.Get("http://" + addr + "/api/v1/" + path)
		if err != nil {
			t.Fatal(err)
		}
		var data map[string]any
		err = json.NewDecoder(resp.Body).Decode(&data)
		resp.Body.Close()
		if err != nil || resp.StatusCode != 200 || !check(data) {
			t.Fatalf("unexpected response for %s: %v, %v", path, data, err)
		}
	}
	parent.Close()
	select {
	case err = <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(4 * time.Second):
		t.Fatal("desktop server outlived parent pipe")
	}
	if conn, err := net.DialTimeout("tcp", addr, time.Second); err == nil {
		conn.Close()
		t.Fatal("port still listening after shutdown")
	}
}
