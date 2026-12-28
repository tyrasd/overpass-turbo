// completes the OAuth redirect of osm.org, see js/sync-with-osm.ts
if (new URLSearchParams(location.search).has("code")) {
  new BroadcastChannel("osm-api-auth-complete").postMessage(location.href);
  window.close();
}
