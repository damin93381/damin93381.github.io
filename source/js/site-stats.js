// Reimu supplies the two counter spans before this async script.
(async () => {
  const pv = document.getElementById("busuanzi_value_site_pv");
  const uv = document.getElementById("busuanzi_value_site_uv");
  if (!pv || !uv || location.origin !== "https://damin93381.github.io") return;

  const visitorFlag = "vercount_visited";
  try {
    const response = await fetch("https://events.vercount.one/api/v2/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        url: location.origin + location.pathname,
        isNewUv: !localStorage.getItem(visitorFlag),
      }),
    });
    if (!response.ok) return;
    const result = await response.json();
    if (result.status !== "success") return;
    const { site_pv, site_uv } = result.data;
    if (![site_pv, site_uv].every(n => Number.isSafeInteger(n) && n >= 0)) return;
    pv.textContent = site_pv;
    uv.textContent = site_uv;
    localStorage.setItem(visitorFlag, "1");
  } catch {
    // Network or storage unavailable. Leave the optional footer row hidden.
  }
})();
