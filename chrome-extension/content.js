(() => {
  const MAX_LINES = 400;
  const capturedLines = [];
  const seenKeys = new Set();

  function detectPlatform() {
    const h = window.location.hostname.toLowerCase();
    if (h.includes("meet.google.com")) return "Google Meet";
    if (h.includes("webex.com")) return "Cisco Webex";
    if (h.includes("zoom.us")) return "Zoom";
    if (h.includes("teams.microsoft.com") || h.includes("teams.live.com"))
      return "Microsoft Teams";
    if (h.includes("meet.jit.si")) return "Jitsi Meet";
    if (h.includes("zoho.")) return "Zoho Meeting";
    if (h.includes("slack.com")) return "Slack Huddle";
    if (h.includes("discord.com")) return "Discord Voice";
    return "Browser Meeting";
  }

  function addCaption(speaker, text) {
    const cleanText = (text || "").replace(/\s+/g, " ").trim();
    if (!cleanText || cleanText.length < 3) return;
    const cleanSpeaker = (speaker || "Speaker").replace(/\s+/g, " ").trim();
    const key = `${cleanSpeaker}::${cleanText}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    capturedLines.push(`${cleanSpeaker}: ${cleanText}`);
    if (capturedLines.length > MAX_LINES) {
      capturedLines.shift();
    }
  }

  function scanPlatformCaptions() {
    // 1. Google Meet
    document
      .querySelectorAll('[jsname="tgaKEf"], .a4cQT, .iOzk7')
      .forEach((block) => {
        const speakerEl =
          block.closest("[data-sender-name]") ||
          block.parentElement?.querySelector(".zs7s8d, .KcIKyf");
        const speaker =
          speakerEl?.getAttribute("data-sender-name") ||
          speakerEl?.textContent ||
          "Speaker";
        addCaption(speaker, block.textContent);
      });

    // 2. Cisco Webex (Webex captions & transcript panel)
    document
      .querySelectorAll(
        '[data-test="closed-caption-text"], [class*="ClosedCaptions"], [class*="caption-text"], [class*="transcript-item"]'
      )
      .forEach((el) => {
        const speaker =
          el.parentElement?.querySelector(
            '[class*="speaker"], [class*="name"], [data-test*="speaker"]'
          )?.textContent || "Speaker";
        addCaption(speaker, el.textContent);
      });

    // 3. Zoom Web Client
    document
      .querySelectorAll(
        '.caption-window__text, [class*="closed-caption"], [class*="live-transcript"]'
      )
      .forEach((el) => {
        const speaker =
          el.querySelector('[class*="speaker"], [class*="user-name"]')
            ?.textContent || "Speaker";
        addCaption(speaker, el.textContent);
      });

    // 4. Microsoft Teams
    document
      .querySelectorAll(
        '[data-tid="closed-captions-renderer"] [data-tid="caption-item"], [data-tid="closed-caption-v2-message"]'
      )
      .forEach((el) => {
        const speaker =
          el.querySelector('[data-tid="author-name"], [data-tid="speaker-name"]')
            ?.textContent || "Speaker";
        const body =
          el.querySelector('[data-tid="caption-text"]')?.textContent ||
          el.textContent;
        addCaption(speaker, body);
      });

    // 5. Jitsi / Zoho / Generic live aria-live subtitle regions
    document
      .querySelectorAll('.subtitle, [class*="subtitle"], [id*="subtitles"]')
      .forEach((el) => {
        addCaption("Speaker", el.textContent);
      });
  }

  function collectParticipants() {
    const selectors = [
      "[data-participant-id]",
      "[data-sender-name]",
      '[data-test*="participant-name"]',
      '[class*="participants-item__display-name"]',
      '[data-tid="roster-participant-name"]',
      '[class*="roster-item"] [class*="name"]',
    ];
    const names = new Set();
    document.querySelectorAll(selectors.join(",")).forEach((el) => {
      const txt = (
        el.getAttribute("data-sender-name") ||
        el.textContent ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim();
      if (txt && txt.length >= 2 && txt.length <= 45) {
        names.add(txt);
      }
    });
    return Array.from(names).slice(0, 30);
  }

  const observer = new MutationObserver(() => {
    scanPlatformCaptions();
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "GET_MEETING_CAPTIONS") {
      scanPlatformCaptions();
      sendResponse({
        ok: true,
        platform: detectPlatform(),
        title: document.title || `${detectPlatform()} Sync`,
        url: window.location.href,
        transcript: capturedLines.join("\n"),
        lineCount: capturedLines.length,
        participants: collectParticipants(),
      });
    }
    return true;
  });
})();
