package httpapi

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
)

// The browser holds the random capability. Only its digest reaches the store.
func (s *Server) guestCookieName() string {
	if s.production {
		return "__Host-travelverse"
	}
	return "travelverse-dev"
}

func guestID(token string) string {
	digest := sha256.Sum256([]byte(token))
	return hex.EncodeToString(digest[:])
}

func (s *Server) owner(r *http.Request) string {
	cookie, err := r.Cookie(s.guestCookieName())
	if err != nil || len(cookie.Value) != 64 {
		return ""
	}
	if _, err := hex.DecodeString(cookie.Value); err != nil {
		return ""
	}
	return guestID(cookie.Value)
}

func (s *Server) createOwner(w http.ResponseWriter, r *http.Request) string {
	if owner := s.owner(r); owner != "" {
		return owner
	}
	var key [32]byte
	rand.Read(key[:])
	token := hex.EncodeToString(key[:])
	http.SetCookie(w, &http.Cookie{
		Name: s.guestCookieName(), Value: token, Path: "/", MaxAge: 365 * 24 * 60 * 60,
		Secure: s.production, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	})
	return guestID(token)
}
