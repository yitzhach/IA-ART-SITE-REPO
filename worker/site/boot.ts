// The one inline script: applies the visitor's saved light / dark choice before the first paint, so the page never
// flashes the other theme. Inline rather than /site/theme.js in the head, because a script file there blocks the first
// paint for a round trip (Lighthouse counted 300 ms on a phone). The CSP allows exactly this text by its hash; the
// switch itself (theme.js) loads with the other scripts, deferred. tests/site/layout.test.ts checks the hash.
export const THEME_BOOT =
  "(function(){try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}})()";

/** CSP source for THEME_BOOT: 'sha256-' + base64(sha256(THEME_BOOT)). */
export const THEME_BOOT_HASH = "'sha256-IBRaQebQ8tDdRXizVncGEcpiEyyCEHlnkdX80XyPQmQ='";
