(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const fileInput = $("textLensFile");
  if (!fileInput) return;

  const ui = {
    preview: $("textLensPreview"),
    image: $("textLensImage"),
    run: $("textLensRun"),
    status: $("textLensStatus"),
    results: $("textLensResults"),
    output: $("textLensOutput"),
    count: $("textLensCount"),
    insights: $("textLensInsights"),
    entities: $("textLensEntities"),
    blocks: $("textLensBlocks"),
    copy: $("textLensCopy")
  };

  let selectedFile = null;
  let recognizedText = "";
  let objectUrl = null;
  let worker = null;

  const PATTERNS = {
    email: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    url: /\b(?:https?:\/\/|www\.)[^\s<>()]+/gi,
    phone: /(?:\+\s?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}\b/g,
    date: /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{2,4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{2,4})\b/gi,
    money: /(?:₹|Rs\.?|INR|USD|\$|€|£)\s?\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{2})?\s?(?:INR|USD)\b/gi,
    percentage: /\b\d+(?:\.\d+)?\s?%/g,
    time: /\b(?:[01]?\d|2[0-3]):[0-5]\d(?:\s?(?:AM|PM))?\b/gi,
    reference: /\b(?:invoice|order|receipt|booking|ticket|reference|ref|transaction|tracking)\s*(?:no\.?|number|#|id)?\s*[:#-]?\s*[A-Z0-9/-]{4,}\b/gi
  };

  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus("Choose an image file to scan.");
      fileInput.value = "";
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setStatus("This image is over 20 MB. Resize it before scanning.");
      fileInput.value = "";
      return;
    }
    selectedFile = file;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    ui.image.src = objectUrl;
    ui.preview.hidden = false;
    ui.results.hidden = true;
    ui.run.disabled = false;
    setStatus(file.name + " is ready. Text Lens will read and analyse its contents.");
  });

  ui.run.addEventListener("click", scan);
  ui.copy.addEventListener("click", copyText);

  async function scan() {
    if (!selectedFile || !window.Tesseract) {
      setStatus("The OCR engine is unavailable. Check your connection and refresh.");
      return;
    }

    ui.run.disabled = true;
    ui.results.hidden = true;
    setStatus("Reading text, mapping layout and analysing context…");

    try {
      worker = await window.Tesseract.createWorker("eng");
      const result = await worker.recognize(selectedFile);
      const data = result.data || {};
      const rawLines = (data.lines || []).map((line, index) => ({
        text: clean(line.text || ""),
        confidence: Number(line.confidence) || 0,
        bbox: line.bbox || {},
        index
      })).filter(line => line.text);

      recognizedText = String(data.text || rawLines.map(line => line.text).join("\n")).replace(/\r\n?/g, "\n").trim();
      const words = (data.words || []).filter(word => clean(word.text || ""));
      const lines = rawLines.length ? rawLines : fallbackLines(recognizedText);
      const analysis = analyseDocument(recognizedText, lines, words);

      ui.output.value = recognizedText || "No readable text found. Try a sharper, brighter image.";
      ui.count.textContent = lines.length + " text lines · " + words.length + " words";
      renderAnalysis(analysis, lines);
      ui.results.hidden = false;
      setStatus("Analysis complete. Check important numbers and names against the original image.");
    } catch (error) {
      setStatus("Couldn't scan this image: " + (error && error.message ? error.message : "OCR error"));
    } finally {
      if (worker) {
        try { await worker.terminate(); } catch (_) {}
        worker = null;
      }
      ui.run.disabled = !selectedFile;
    }
  }

  function analyseDocument(text, lines, words) {
    const normalized = text.replace(/\r/g, "");
    const lower = normalized.toLowerCase();
    const entities = extractEntities(normalized);
    const type = detectDocumentType(lower, lines, entities);
    const structure = classifyLines(lines);
    const relations = inferRelations(lines, entities);
    const keyFacts = selectKeyFacts(type, entities, lines, relations);
    const confidence = calculateConfidence(lines, words, text);
    const summary = buildSummary(type, keyFacts, structure, lines);
    const actions = suggestActions(type, entities, relations);

    return { type, entities, structure, relations, keyFacts, confidence, summary, actions, wordCount: words.length || countWords(text) };
  }

  function detectDocumentType(text, lines, entities) {
    const scores = [
      ["Receipt / purchase record", score(text, ["subtotal", "grand total", "amount paid", "change due", "cash", "card", "tax", "gst", "invoice"])],
      ["Invoice", score(text, ["invoice", "bill to", "ship to", "payment terms", "due date", "taxable amount"])],
      ["Business card / contact sheet", score(text, ["linkedin", "www.", "phone", "mobile", "email", "director", "manager", "founder"]) + (entities.email.length ? 1 : 0)],
      ["Schedule / itinerary", score(text, ["schedule", "itinerary", "departure", "arrival", "venue", "agenda", "session"]) + (entities.time.length ? 1 : 0)],
      ["Academic / study notes", score(text, ["chapter", "module", "definition", "advantages", "disadvantages", "conclusion", "references", "abstract"])],
      ["Form / application", score(text, ["full name", "date of birth", "address", "signature", "application", "please fill", "gender"])],
      ["Email / message", score(text, ["subject:", "dear ", "regards", "sent:", "from:", "to:"])],
      ["Web page / article", score(text, ["read more", "privacy policy", "terms of service", "share this", "subscribe", "©"])]
    ];
    scores.sort((a, b) => b[1] - a[1]);
    if (!scores[0] || scores[0][1] < 2) {
      const headingCount = lines.filter(line => isHeading(line.text)).length;
      return headingCount >= 2 ? "Structured document" : "General text";
    }
    return scores[0][0];
  }

  function score(text, terms) {
    return terms.reduce((total, term) => total + (text.includes(term) ? 1 : 0), 0);
  }

  function extractEntities(text) {
    const output = {};
    Object.keys(PATTERNS).forEach(kind => {
      const matches = text.match(PATTERNS[kind]) || [];
      output[kind] = unique(matches.map(value => value.replace(/[.,;:]+$/, "").trim())).slice(0, 20);
    });
    return output;
  }

  function classifyLines(lines) {
    const result = { headings: [], paragraphs: [], listItems: [], tableRows: [], labels: [] };
    lines.forEach((line, index) => {
      const value = line.text;
      if (isList(value)) result.listItems.push(index);
      else if (isHeading(value)) result.headings.push(index);
      else if (looksLikeTableRow(value)) result.tableRows.push(index);
      else if (looksLikeLabel(value)) result.labels.push(index);
      else result.paragraphs.push(index);
    });
    return result;
  }

  function isHeading(value) {
    const words = value.trim().split(/\s+/);
    return value.length <= 72 && words.length <= 10 &&
      (value === value.toUpperCase() && /[A-Z]/.test(value) ||
       /^(chapter|module|section|invoice|receipt|summary|agenda|experience|education|skills|contact|about)\b/i.test(value));
  }

  function isList(value) {
    return /^\s*(?:[-*•▪◦]|\d{1,3}[.)])\s+/.test(value);
  }

  function looksLikeTableRow(value) {
    return (value.match(/\s{2,}|\t|\|/g) || []).length >= 2 ||
      /\b(?:qty|quantity|rate|price|amount|description|total)\b/i.test(value) && /\d/.test(value);
  }

  function looksLikeLabel(value) {
    return value.length <= 48 && /^(?:name|date|email|phone|address|subject|from|to|amount|total|due date|invoice no\.?)\s*[:\-]?$/i.test(value);
  }

  function inferRelations(lines, entities) {
    const relations = [];
    const labelMap = [
      ["invoice number", /invoice\s*(?:no\.?|number|#)?\s*[:#-]?\s*(.+)/i],
      ["order number", /order\s*(?:no\.?|number|#)?\s*[:#-]?\s*(.+)/i],
      ["total amount", /(?:grand\s+total|total\s+due|amount\s+due|total)\s*[:\-]?\s*(.+)/i],
      ["date", /(?:invoice\s+date|date|issued|due date)\s*[:\-]?\s*(.+)/i],
      ["recipient", /(?:bill\s+to|ship\s+to|customer|client|to)\s*[:\-]?\s*(.+)/i],
      ["phone", /(?:phone|mobile|tel)\s*[:\-]?\s*(.+)/i],
      ["email", /(?:email|e-mail)\s*[:\-]?\s*(.+)/i]
    ];
    lines.forEach((line, index) => {
      labelMap.forEach(([label, regex]) => {
        const match = line.text.match(regex);
        if (match && match[1]) relations.push({ label, value: match[1].trim(), sourceLine: index, confidence: "label match" });
        else if (regex.test(line.text) && lines[index + 1]) {
          relations.push({ label, value: lines[index + 1].text, sourceLine: index + 1, confidence: "adjacent line" });
        }
      });
    });
    if (!relations.some(item => item.label === "total amount") && entities.money.length) {
      relations.push({ label: "money found", value: entities.money[entities.money.length - 1], sourceLine: -1, confidence: "pattern match" });
    }
    return dedupeRelations(relations).slice(0, 12);
  }

  function selectKeyFacts(type, entities, lines, relations) {
    const facts = [];
    const add = (label, value) => {
      if (value && !facts.some(item => item.label === label && item.value === value)) facts.push({ label, value });
    };
    if (entities.date[0]) add("Date", entities.date[0]);
    if (entities.money.length) add("Amounts", entities.money.slice(0, 3).join(" · "));
    if (entities.email[0]) add("Email", entities.email[0]);
    if (entities.phone[0]) add("Phone", entities.phone[0]);
    if (entities.url[0]) add("Website", entities.url[0]);
    if (entities.reference[0]) add("Reference", entities.reference[0]);
    relations.forEach(item => {
      if (["invoice number", "order number", "total amount", "recipient"].includes(item.label)) add(titleCase(item.label), item.value);
    });
    const heading = lines.find(line => isHeading(line.text));
    if (heading) add("Likely title", heading.text);
    return facts.slice(0, 8);
  }

  function calculateConfidence(lines, words, text) {
    const average = lines.length
      ? lines.reduce((sum, line) => sum + (line.confidence || 0), 0) / lines.length
      : 0;
    const coverage = Math.min(1, countWords(text) / 12);
    const scoreValue = Math.round((average * 0.85) + (coverage * 15));
    return { score: Math.max(0, Math.min(100, scoreValue)), average: Math.round(average), label: scoreValue >= 85 ? "High" : scoreValue >= 65 ? "Moderate" : "Needs review" };
  }

  function buildSummary(type, facts, structure, lines) {
    const parts = ["Likely content: " + type.toLowerCase() + "."];
    if (facts.length) parts.push("Detected " + facts.slice(0, 3).map(item => item.label.toLowerCase() + " (" + item.value + ")").join(", ") + ".");
    const sections = [];
    if (structure.headings.length) sections.push(structure.headings.length + " heading" + plural(structure.headings.length));
    if (structure.listItems.length) sections.push(structure.listItems.length + " list item" + plural(structure.listItems.length));
    if (structure.tableRows.length) sections.push(structure.tableRows.length + " possible table row" + plural(structure.tableRows.length));
    if (sections.length) parts.push("Layout signals: " + sections.join(", ") + ".");
    if (!facts.length && lines.length) parts.push("No high-confidence contact, date or amount fields were identified.");
    return parts.join(" ");
  }

  function suggestActions(type, entities, relations) {
    const actions = [];
    if (/invoice|receipt|purchase/i.test(type)) actions.push("Verify the total, tax and reference number before recording this transaction.");
    if (/schedule|itinerary/i.test(type)) actions.push("Review detected dates and times, then add confirmed items to your calendar.");
    if (/business card|contact/i.test(type)) actions.push("Save the detected email, phone number and website as a contact.");
    if (/academic|study/i.test(type)) actions.push("Turn the detected headings and list items into structured study notes.");
    if (/email|message/i.test(type)) actions.push("Review the sender, recipient and subject before replying or forwarding.");
    if (entities.url.length) actions.push("Open extracted links only after checking that the destination is trusted.");
    if (!actions.length) actions.push("Copy the extracted text or review the detected sections below.");
    if (relations.length) actions.push("Check label-to-value matches against the image; OCR can misread nearby fields.");
    return unique(actions).slice(0, 4);
  }

  function renderAnalysis(analysis, lines) {
    ui.insights.innerHTML = [
      chip("Document", analysis.type),
      chip("OCR confidence", analysis.confidence.label + " · " + analysis.confidence.score + "%"),
      chip("Words", analysis.wordCount),
      chip("Headings", analysis.structure.headings.length),
      chip("Lists", analysis.structure.listItems.length),
      chip("Possible rows", analysis.structure.tableRows.length)
    ].join("");

    const analysisPanel = ensurePanel("textLensAnalysis", ui.output);
    analysisPanel.innerHTML =
      '<section class="tl-analysis-section"><h4>What Text Lens understood</h4><p>' + escapeHtml(analysis.summary) + '</p></section>' +
      '<section class="tl-analysis-section"><h4>Key information</h4>' +
      (analysis.keyFacts.length ? '<div class="tl-fact-grid">' + analysis.keyFacts.map(item => '<div class="tl-fact"><small>' + escapeHtml(item.label) + '</small><strong>' + escapeHtml(item.value) + '</strong></div>').join("") + '</div>' : '<p>No key fields confidently identified.</p>') +
      '</section>' +
      '<section class="tl-analysis-section"><h4>Suggested next steps</h4><ul>' + analysis.actions.map(item => '<li>' + escapeHtml(item) + '</li>').join("") + '</ul></section>' +
      (analysis.relations.length ? '<section class="tl-analysis-section"><h4>Field relationships</h4><div class="tl-relations">' + analysis.relations.map(item => '<span class="tl-chip"><b>' + escapeHtml(titleCase(item.label)) + '</b> ' + escapeHtml(item.value) + '</span>').join("") + '</div></section>' : "");

    const entityItems = Object.entries(analysis.entities).flatMap(([kind, values]) => values.map(value => ({ kind: titleCase(kind), value })));
    ui.entities.innerHTML = entityItems.length
      ? entityItems.map(item => '<span class="tl-chip"><b>' + escapeHtml(item.kind) + ':</b> ' + escapeHtml(item.value) + '</span>').join("")
      : '<span class="tl-chip">No structured entities found</span>';

    const blockLabels = new Map();
    Object.entries(analysis.structure).forEach(([kind, indexes]) => indexes.forEach(index => blockLabels.set(index, kind)));
    ui.blocks.innerHTML = lines.slice(0, 60).map((line, index) => {
      const category = titleCase(blockLabels.get(index) || "paragraph");
      const confidence = line.confidence ? Math.round(line.confidence) + "% OCR confidence" : "OCR region";
      return '<article class="tl-block"><small>' + category + ' · ' + confidence + '</small><p>' + escapeHtml(line.text) + '</p></article>';
    }).join("");
  }

  function ensurePanel(id, before) {
    let panel = $(id);
    if (!panel) {
      panel = document.createElement("div");
      panel.id = id;
      panel.className = "tl-analysis";
      before.parentNode.insertBefore(panel, before);
    }
    return panel;
  }

  function chip(label, value) {
    return '<span class="tl-chip"><b>' + escapeHtml(String(value)) + '</b>' + escapeHtml(label) + '</span>';
  }

  function dedupeRelations(items) {
    const seen = new Set();
    return items.filter(item => {
      const key = item.label + "|" + item.value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function fallbackLines(text) {
    return text.split(/\n+/).map((value, index) => ({ text: clean(value), confidence: 0, bbox: {}, index })).filter(item => item.text);
  }

  function countWords(value) {
    return (value.match(/\b[\w'-]+\b/g) || []).length;
  }

  function clean(value) {
    return String(value).replace(/\s+/g, " ").trim();
  }

  function unique(values) {
    return [...new Set(values)];
  }

  function titleCase(value) {
    return String(value).replace(/([A-Z])/g, " $1").replace(/[_-]/g, " ").replace(/\b\w/g, char => char.toUpperCase());
  }

  function plural(number) {
    return number === 1 ? "" : "s";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function setStatus(message) {
    ui.status.textContent = message;
  }

  async function copyText() {
    if (!recognizedText) {
      setStatus("Scan an image before copying text.");
      return;
    }
    try {
      await navigator.clipboard.writeText(recognizedText);
    } catch (_) {
      ui.output.value = recognizedText;
      ui.output.select();
      document.execCommand("copy");
    }
    setStatus("Extracted text copied.");
  }

  window.addEventListener("beforeunload", () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (worker) worker.terminate();
  });
})();