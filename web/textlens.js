(() => {
  const $ = id => document.getElementById(id);
  const fileInput = $("textLensFile");
  if (!fileInput) return;
  let selectedFile = null;
  let recognizedText = "";

  fileInput.addEventListener("change", () => {
    selectedFile = fileInput.files && fileInput.files[0];
    if (!selectedFile) return;
    if (!selectedFile.type.startsWith("image/")) {
      $("textLensStatus").textContent = "Please choose an image file.";
      return;
    }
    $("textLensImage").src = URL.createObjectURL(selectedFile);
    $("textLensPreview").hidden = false;
    $("textLensRun").disabled = false;
    $("textLensResults").hidden = true;
    $("textLensStatus").textContent = selectedFile.name + " ready. Scan when you're ready.";
  });

  $("textLensRun").addEventListener("click", async () => {
    if (!selectedFile) return;
    if (!window.Tesseract) {
      $("textLensStatus").textContent = "OCR engine couldn't load. Check your connection and refresh.";
      return;
    }
    const button = $("textLensRun");
    button.disabled = true;
    $("textLensStatus").textContent = "Reading image… detecting text regions and structure.";
    try {
      const worker = await Tesseract.createWorker("eng");
      const result = await worker.recognize(selectedFile);
      await worker.terminate();
      const data = result.data || {};
      const words = (data.words || []).filter(w => (w.text || "").trim());
      recognizedText = (data.text || "").trim();
      const lines = (data.lines || []).map(line => ({
        text: (line.text || "").trim(),
        confidence: Math.round(line.confidence || 0),
        bbox: line.bbox
      })).filter(line => line.text);
      $("textLensOutput").value = recognizedText || "No readable text found. Try a sharper, brighter image.";
      $("textLensCount").textContent = lines.length + " text lines · " + words.length + " words";
      renderInsights(recognizedText, lines, words);
      $("textLensResults").hidden = false;
      $("textLensStatus").textContent = "Scan complete. Review the extracted text and detected details.";
    } catch (error) {
      $("textLensStatus").textContent = "Couldn't scan this image: " + (error && error.message ? error.message : "OCR error");
    } finally {
      button.disabled = false;
    }
  });

  $("textLensCopy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(recognizedText);
      $("textLensStatus").textContent = "Recognized text copied.";
    } catch (_) {
      $("textLensOutput").select();
      document.execCommand("copy");
      $("textLensStatus").textContent = "Recognized text copied.";
    }
  });

  function renderInsights(text, lines, words) {
    const lower = text.toLowerCase();
    const counts = [
      ["Headings", lines.filter(x => x.text.length < 70 && x.text === x.text.toUpperCase() && /[A-Z]/.test(x.text)).length],
      ["Emails", (text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).length],
      ["Links", (text.match(/https?:\/\/[^\s]+|www\.[^\s]+/gi) || []).length],
      ["Numbers", (text.match(/\b\d+(?:[.,:/-]\d+)*\b/g) || []).length],
      ["Lists", lines.filter(x => /^\s*(?:[-*•]|\d+[.)])\s/.test(x.text)).length]
    ];
    $("textLensInsights").innerHTML = counts.filter(x => x[1] > 0).map(x => '<span class="tl-chip"><b>' + x[1] + '</b>' + x[0] + '</span>').join("") || '<span class="tl-chip">Text detected</span>';

    const entities = [];
    const patterns = [
      ["Email", /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi],
      ["URL", /https?:\/\/[^\s]+|www\.[^\s]+/gi],
      ["Phone", /(?:\+?\d[\d ()-]{7,}\d)/g],
      ["Date", /\b(?:\d{1,2}[/-]){1,2}\d{2,4}\b/g],
      ["Amount", /(?:₹|\$|€|£)\s?\d[\d,.]*/g]
    ];
    patterns.forEach(([kind, regex]) => {
      const matches = [...new Set(text.match(regex) || [])].slice(0, 8);
      matches.forEach(value => entities.push({kind, value}));
    });
    $("textLensEntities").innerHTML = entities.map(item => '<span class="tl-chip"><b>' + item.kind + ':</b> ' + escapeHtml(item.value) + '</span>').join("");

    $("textLensBlocks").innerHTML = lines.slice(0, 30).map(line => {
      const category = classify(line.text);
      const confidence = line.confidence ? line.confidence + "% confidence" : "OCR region";
      return '<article class="tl-block"><small>' + category + ' · ' + confidence + '</small><p>' + escapeHtml(line.text) + '</p></article>';
    }).join("");
  }

  function classify(line) {
    if (/^\s*(?:[-*•]|\d+[.)])\s/.test(line)) return "List item";
    if (/^[A-Z0-9\s:|_-]{4,}$/.test(line) && line.length < 72) return "Possible heading";
    if (/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(line)) return "Email address";
    if (/^(?:https?:\/\/|www\.)/i.test(line)) return "Web link";
    if (/^\s*\d+[.)]?\s/.test(line)) return "Numbered content";
    if (line.length > 130) return "Paragraph";
    return "Text line";
  }

  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  }
})();