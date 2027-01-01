// Command desktop runs the bundled, per-window sample API. It deliberately
// ignores deployment environment variables, including credentials and ports.
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"time"

	httpapi "github.com/travelverse/lyapp/services/api/internal/http"
	"github.com/travelverse/lyapp/services/api/internal/store"
)

func main() {
	if err := run(os.Stdin, os.Stdout); err != nil {
		log.Fatal(err)
	}
}

func run(parent io.Reader, ready io.Writer) error {
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()
	srv := &http.Server{
		Handler:           httpapi.NewServer(store.NewMemoryStore()).Handler(),
		ReadHeaderTimeout: 3 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       30 * time.Second,
	}
	if _, err := fmt.Fprintln(ready, listener.Addr()); err != nil {
		return err
	}
	// Even if the window process terminates unexpectedly, Windows closes its
	// pipe handle, so the child does not linger with the guest's data.
	closed := make(chan struct{})
	go func() {
		_, _ = io.Copy(io.Discard, parent)
		close(closed)
	}()
	stopped := make(chan error, 1)
	go func() { stopped <- srv.Serve(listener) }()
	select {
	case err = <-stopped:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	case <-closed:
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		return srv.Shutdown(ctx)
	}
}
