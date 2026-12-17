/**
 * Local Diff Vault — Workbench UI Controller
 */
(function () {
  'use strict';

  const DE = window.DiffEngine;

  const state = {
    activePreset: 'env',
    viewMode: 'split', // 'split' | 'unified' | 'merge'
    theme: 'dark',
    editorsCollapsed: false,
    options: {
      ignoreWhitespace: false,
      ignoreCase: false,
      canonicalizeJson: false,
      sortLines: false,
    },
    maskSecretsOnExport: true,
    mergeChoices: {}, // hunkId -> 'left' | 'right' | 'both'
    activeHunkCursor: -1,
  };

  let lastDiff = null;
  let toastTimer = null;

  const els = {
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    shieldBanner: document.getElementById('shieldBanner'),
    shieldHeadline: document.getElementById('shieldHeadline'),
    shieldDetail: document.getElementById('shieldDetail'),
    maskExportToggle: document.getElementById('maskExportToggle'),
    swapBtn: document.getElementById('swapBtn'),
    clearBtn: document.getElementById('clearBtn'),
    toggleEditorsBtn: document.getElementById('toggleEditorsBtn'),
    editorsGrid: document.getElementById('editorsGrid'),
    leftDropZone: document.getElementById('leftDropZone'),
    rightDropZone: document.getElementById('rightDropZone'),
    leftFileName: document.getElementById('leftFileName'),
    rightFileName: document.getElementById('rightFileName'),
    leftFileInput: document.getElementById('leftFileInput'),
    rightFileInput: document.getElementById('rightFileInput'),
    leftTextarea: document.getElementById('leftTextarea'),
    rightTextarea: document.getElementById('rightTextarea'),
    viewModeSwitch: document.getElementById('viewModeSwitch'),
    optIgnoreWs: document.getElementById('optIgnoreWs'),
    optIgnoreCase: document.getElementById('optIgnoreCase'),
    optJsonCanon: document.getElementById('optJsonCanon'),
    optSortLines: document.getElementById('optSortLines'),
    statAdd: document.getElementById('statAdd'),
    statDel: document.getElementById('statDel'),
    statEq: document.getElementById('statEq'),
    statHunks: document.getElementById('statHunks'),
    jsonStatusNote: document.getElementById('jsonStatusNote'),
    prevHunkBtn: document.getElementById('prevHunkBtn'),
    nextHunkBtn: document.getElementById('nextHunkBtn'),
    hunkPosLabel: document.getElementById('hunkPosLabel'),
    copyPatchBtn: document.getElementById('copyPatchBtn'),
    downloadPatchBtn: document.getElementById('downloadPatchBtn'),
    diffOutputContainer: document.getElementById('diffOutputContainer'),
    mergeOutputPanel: document.getElementById('mergeOutputPanel'),
    mergeSummaryText: document.getElementById('mergeSummaryText'),
    keepAllLeftBtn: document.getElementById('keepAllLeftBtn'),
    keepAllRightBtn: document.getElementById('keepAllRightBtn'),
    copyMergedBtn: document.getElementById('copyMergedBtn'),
    downloadMergedBtn: document.getElementById('downloadMergedBtn'),
    mergedCodePreview: document.getElementById('mergedCodePreview'),
    toast: document.getElementById('toast'),
  };

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function renderSegmentsHtml(segments, markClass) {
    if (!segments || segments.length === 0) return '&nbsp;';
    const html = segments
      .map((seg) => {
        const safe = escapeHtml(seg.text);
        return seg.changed ? `<mark class="${markClass}">${safe}</mark>` : safe;
      })
      .join('');
    return html || '&nbsp;';
  }

  function copyToClipboard(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(`Copied ${label}`),
        () => fallbackCopy(text, label)
      );
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(`Copied ${label}`);
    } catch (_) {
      showToast('Copy failed — please copy manually');
    }
    document.body.removeChild(ta);
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${filename}`);
  }

  function updateSecretShield() {
    const scan = DE.scanSecrets(els.leftTextarea.value, els.rightTextarea.value);
    if (scan.total > 0) {
      els.shieldBanner.classList.add('has-secrets');
      const plural = scan.total === 1 ? 'pattern' : 'patterns';
      els.shieldHeadline.textContent = `Detected ${scan.total} sensitive ${plural} — 0 bytes sent over network (100% local)`;
      const breakdown = Object.entries(scan.countsByType)
        .map(([label, count]) => `${count} ${label}`)
        .join(' · ');
      els.shieldDetail.textContent = `Matched: ${breakdown}`;
    } else {
      els.shieldBanner.classList.remove('has-secrets');
      els.shieldHeadline.textContent = 'Secret Shield Active · 0 sensitive patterns detected — 0 bytes sent over network (100% local)';
      els.shieldDetail.textContent = 'Monitors AWS keys, GitHub tokens, Stripe keys, AI API keys, JWTs, Private Key headers, and emails.';
    }
  }

  function renderSplitView(diff) {
    if (diff.blocks.length === 0) {
      els.diffOutputContainer.innerHTML = '<div class="empty-state">Both editors are empty. Paste text or drop files above to begin comparing.</div>';
      return;
    }

    const rows = [];
    for (const block of diff.blocks) {
      if (block.kind === 'equal') {
        for (const row of block.lines) {
          rows.push(
            `<tr>` +
              `<td class="diff-ln">${row.leftLineNo}</td>` +
              `<td class="diff-sign"></td>` +
              `<td class="diff-code">${escapeHtml(row.leftText) || '&nbsp;'}</td>` +
              `<td class="diff-ln split-divider">${row.rightLineNo}</td>` +
              `<td class="diff-sign"></td>` +
              `<td class="diff-code">${escapeHtml(row.rightText) || '&nbsp;'}</td>` +
            `</tr>`
          );
        }
      } else {
        block.splitRows.forEach((sr, idx) => {
          const anchorAttr = idx === 0 ? ` class="hunk-anchor" data-hunk-id="${block.id}"` : '';
          const leftHtml = sr.left
            ? `<td class="diff-ln ln-del">${sr.left.lineNo}</td>` +
              `<td class="diff-sign sign-del">-</td>` +
              `<td class="diff-code cell-del">${renderSegmentsHtml(sr.left.segments, 'intra-del')}</td>`
            : `<td class="diff-ln cell-empty"></td><td class="diff-sign cell-empty"></td><td class="diff-code cell-empty">&nbsp;</td>`;

          const rightHtml = sr.right
            ? `<td class="diff-ln ln-add split-divider">${sr.right.lineNo}</td>` +
              `<td class="diff-sign sign-add">+</td>` +
              `<td class="diff-code cell-add">${renderSegmentsHtml(sr.right.segments, 'intra-add')}</td>`
            : `<td class="diff-ln cell-empty split-divider"></td><td class="diff-sign cell-empty"></td><td class="diff-code cell-empty">&nbsp;</td>`;

          rows.push(`<tr${anchorAttr}>${leftHtml}${rightHtml}</tr>`);
        });
      }
    }

    els.diffOutputContainer.innerHTML =
      `<table class="diff-table"><colgroup>` +
      `<col style="width:48px"><col style="width:22px"><col>` +
      `<col style="width:48px"><col style="width:22px"><col>` +
      `</colgroup><tbody>${rows.join('')}</tbody></table>`;
  }

  function renderUnifiedView(diff) {
    if (diff.blocks.length === 0) {
      els.diffOutputContainer.innerHTML = '<div class="empty-state">Both editors are empty. Paste text or drop files above to begin comparing.</div>';
      return;
    }

    const rows = [];
    for (const block of diff.blocks) {
      if (block.kind === 'equal') {
        for (const row of block.lines) {
          rows.push(
            `<tr>` +
              `<td class="diff-ln">${row.leftLineNo}</td>` +
              `<td class="diff-ln">${row.rightLineNo}</td>` +
              `<td class="diff-sign"></td>` +
              `<td class="diff-code">${escapeHtml(row.leftText) || '&nbsp;'}</td>` +
            `</tr>`
          );
        }
      } else {
        let anchored = false;
        // Build intraline lookup from paired splitRows
        const leftSegMap = new Map();
        const rightSegMap = new Map();
        for (const sr of block.splitRows) {
          if (sr.left) leftSegMap.set(sr.left.lineNo, sr.left.segments);
          if (sr.right) rightSegMap.set(sr.right.lineNo, sr.right.segments);
        }

        for (const l of block.leftLines) {
          const anchorAttr = !anchored ? ` class="hunk-anchor" data-hunk-id="${block.id}"` : '';
          anchored = true;
          const segs = leftSegMap.get(l.lineNo) || [{ text: l.text, changed: false }];
          rows.push(
            `<tr${anchorAttr}>` +
              `<td class="diff-ln ln-del">${l.lineNo}</td>` +
              `<td class="diff-ln ln-del"></td>` +
              `<td class="diff-sign sign-del">-</td>` +
              `<td class="diff-code cell-del">${renderSegmentsHtml(segs, 'intra-del')}</td>` +
            `</tr>`
          );
        }

        for (const r of block.rightLines) {
          const anchorAttr = !anchored ? ` class="hunk-anchor" data-hunk-id="${block.id}"` : '';
          anchored = true;
          const segs = rightSegMap.get(r.lineNo) || [{ text: r.text, changed: false }];
          rows.push(
            `<tr${anchorAttr}>` +
              `<td class="diff-ln ln-add"></td>` +
              `<td class="diff-ln ln-add">${r.lineNo}</td>` +
              `<td class="diff-sign sign-add">+</td>` +
              `<td class="diff-code cell-add">${renderSegmentsHtml(segs, 'intra-add')}</td>` +
            `</tr>`
          );
        }
      }
    }

    els.diffOutputContainer.innerHTML =
      `<table class="diff-table"><colgroup>` +
      `<col style="width:48px"><col style="width:48px"><col style="width:22px"><col>` +
      `</colgroup><tbody>${rows.join('')}</tbody></table>`;
  }

  function renderMergeView(diff) {
    if (diff.blocks.length === 0) {
      els.diffOutputContainer.innerHTML = '<div class="empty-state">Both editors are empty.</div>';
      els.mergeOutputPanel.hidden = true;
      return;
    }

    const parts = [];
    for (const block of diff.blocks) {
      if (block.kind === 'equal') {
        const eqRows = block.lines
          .map(
            (row) =>
              `<tr>` +
                `<td class="diff-ln">${row.leftLineNo}</td>` +
                `<td class="diff-ln">${row.rightLineNo}</td>` +
                `<td class="diff-sign"></td>` +
                `<td class="diff-code">${escapeHtml(row.leftText) || '&nbsp;'}</td>` +
              `</tr>`
          )
          .join('');
        parts.push(
          `<table class="diff-table"><colgroup><col style="width:48px"><col style="width:48px"><col style="width:22px"><col></colgroup><tbody>${eqRows}</tbody></table>`
        );
      } else {
        const choice = state.mergeChoices[block.id] || 'right';
        const rows = [];
        for (const l of block.leftLines) {
          rows.push(
            `<tr>` +
              `<td class="diff-ln ln-del">${l.lineNo}</td>` +
              `<td class="diff-ln ln-del"></td>` +
              `<td class="diff-sign sign-del">-</td>` +
              `<td class="diff-code cell-del">${escapeHtml(l.text) || '&nbsp;'}</td>` +
            `</tr>`
          );
        }
        for (const r of block.rightLines) {
          rows.push(
            `<tr>` +
              `<td class="diff-ln ln-add"></td>` +
              `<td class="diff-ln ln-add">${r.lineNo}</td>` +
              `<td class="diff-sign sign-add">+</td>` +
              `<td class="diff-code cell-add">${escapeHtml(r.text) || '&nbsp;'}</td>` +
            `</tr>`
          );
        }

        parts.push(
          `<div class="merge-block hunk-anchor" data-hunk-id="${block.id}">` +
            `<div class="merge-hunk-bar">` +
              `<span class="merge-hunk-label">Hunk #${block.id + 1} · -${block.leftLines.length} / +${block.rightLines.length} lines</span>` +
              `<div class="merge-choice-group">` +
                `<button type="button" class="merge-choice-btn${choice === 'left' ? ' active' : ''}" data-hunk="${block.id}" data-choice="left">Keep Left</button>` +
                `<button type="button" class="merge-choice-btn${choice === 'right' ? ' active' : ''}" data-hunk="${block.id}" data-choice="right">Keep Right</button>` +
                `<button type="button" class="merge-choice-btn${choice === 'both' ? ' active' : ''}" data-hunk="${block.id}" data-choice="both">Keep Both</button>` +
              `</div>` +
            `</div>` +
            `<table class="diff-table"><colgroup><col style="width:48px"><col style="width:48px"><col style="width:22px"><col></colgroup><tbody>${rows.join('')}</tbody></table>` +
          `</div>`
        );
      }
    }

    els.diffOutputContainer.innerHTML = parts.join('');
    els.mergeOutputPanel.hidden = false;
    updateMergedPreview();
  }

  function updateMergedPreview() {
    if (!lastDiff) return;
    const mergedText = DE.buildMergedText(lastDiff.blocks, state.mergeChoices, state.maskSecretsOnExport);
    els.mergedCodePreview.textContent = mergedText;

    const totalHunks = lastDiff.stats.hunks;
    let leftCount = 0;
    let rightCount = 0;
    let bothCount = 0;
    for (let i = 0; i < totalHunks; i++) {
      const c = state.mergeChoices[i] || 'right';
      if (c === 'left') leftCount++;
      else if (c === 'both') bothCount++;
      else rightCount++;
    }
    const maskTag = state.maskSecretsOnExport ? ' · Secrets Auto-Masked' : '';
    els.mergeSummaryText.textContent = `${totalHunks} hunks resolved (${leftCount} Left, ${rightCount} Right, ${bothCount} Both)${maskTag}`;
  }

  function updateHunkCursorDisplay() {
    const total = lastDiff ? lastDiff.stats.hunks : 0;
    if (total === 0) {
      els.hunkPosLabel.textContent = '0 / 0';
    } else if (state.activeHunkCursor < 0) {
      els.hunkPosLabel.textContent = `— / ${total}`;
    } else {
      els.hunkPosLabel.textContent = `${state.activeHunkCursor + 1} / ${total}`;
    }
  }

  function focusHunk(index) {
    if (!lastDiff || lastDiff.stats.hunks === 0) return;
    const total = lastDiff.stats.hunks;
    const clamped = ((index % total) + total) % total;
    state.activeHunkCursor = clamped;

    els.diffOutputContainer.querySelectorAll('.hunk-anchor.active-hunk').forEach((el) => {
      el.classList.remove('active-hunk');
    });

    const target = els.diffOutputContainer.querySelector(`.hunk-anchor[data-hunk-id="${clamped}"]`);
    if (target) {
      target.classList.add('active-hunk');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    updateHunkCursorDisplay();
  }

  function recomputeAndRender() {
    updateSecretShield();

    const diff = DE.computeDiff(els.leftTextarea.value, els.rightTextarea.value, state.options);
    lastDiff = diff;

    // Reset cursor if out of bounds
    if (state.activeHunkCursor >= diff.stats.hunks) {
      state.activeHunkCursor = diff.stats.hunks > 0 ? 0 : -1;
    }

    // Update stats
    els.statAdd.textContent = `+${diff.stats.additions} additions`;
    els.statDel.textContent = `-${diff.stats.deletions} deletions`;
    els.statEq.textContent = `${diff.stats.unchanged} unchanged`;
    els.statHunks.textContent = `${diff.stats.hunks} ${diff.stats.hunks === 1 ? 'hunk' : 'hunks'}`;

    // JSON Canonicalize status note
    if (state.options.canonicalizeJson) {
      const errs = [];
      if (diff.jsonStatus.left && diff.jsonStatus.left !== 'ok') errs.push('Left is not valid JSON');
      if (diff.jsonStatus.right && diff.jsonStatus.right !== 'ok') errs.push('Right is not valid JSON');
      if (errs.length > 0) {
        els.jsonStatusNote.textContent = `JSON note: ${errs.join(' · ')} (showing raw text)`;
        els.jsonStatusNote.hidden = false;
      } else {
        els.jsonStatusNote.hidden = true;
      }
    } else {
      els.jsonStatusNote.hidden = true;
    }

    if (state.viewMode === 'split') {
      els.mergeOutputPanel.hidden = true;
      renderSplitView(diff);
    } else if (state.viewMode === 'unified') {
      els.mergeOutputPanel.hidden = true;
      renderUnifiedView(diff);
    } else {
      renderMergeView(diff);
    }

    updateHunkCursorDisplay();
  }

  function loadPreset(presetId) {
    const preset = DE.SAMPLE_PRESETS[presetId];
    if (!preset) return;
    state.activePreset = presetId;
    state.mergeChoices = {};
    state.activeHunkCursor = -1;

    els.leftTextarea.value = preset.left;
    els.rightTextarea.value = preset.right;
    els.leftFileName.value = preset.leftName;
    els.rightFileName.value = preset.rightName;

    if (preset.recommendedOptions) {
      state.options.canonicalizeJson = Boolean(preset.recommendedOptions.canonicalizeJson);
      state.options.sortLines = Boolean(preset.recommendedOptions.sortLines);
      els.optJsonCanon.checked = state.options.canonicalizeJson;
      els.optSortLines.checked = state.options.sortLines;
    }

    document.querySelectorAll('.preset-group .chip-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === presetId);
    });

    recomputeAndRender();
  }

  function attachDropZone(zoneEl, textareaEl, filenameEl, fileInputEl) {
    function readFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        textareaEl.value = String(reader.result || '');
        filenameEl.value = file.name;
        state.mergeChoices = {};
        recomputeAndRender();
        showToast(`Loaded ${file.name} locally`);
      };
      reader.readAsText(file);
    }

    zoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      zoneEl.classList.add('drag-over');
    });

    zoneEl.addEventListener('dragleave', () => {
      zoneEl.classList.remove('drag-over');
    });

    zoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      zoneEl.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      readFile(file);
    });

    fileInputEl.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      readFile(file);
      fileInputEl.value = '';
    });
  }

  function bindEvents() {
    let inputDebounce = null;
    function scheduleRecompute() {
      clearTimeout(inputDebounce);
      inputDebounce = setTimeout(() => {
        state.mergeChoices = {};
        recomputeAndRender();
      }, 90);
    }

    els.leftTextarea.addEventListener('input', scheduleRecompute);
    els.rightTextarea.addEventListener('input', scheduleRecompute);

    attachDropZone(els.leftDropZone, els.leftTextarea, els.leftFileName, els.leftFileInput);
    attachDropZone(els.rightDropZone, els.rightTextarea, els.rightFileName, els.rightFileInput);

    // Preset chips
    document.querySelectorAll('.preset-group .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadPreset(btn.dataset.preset);
        showToast(`Loaded "${DE.SAMPLE_PRESETS[btn.dataset.preset].title}"`);
      });
    });

    // Theme toggle
    els.themeToggleBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
    });

    // Swap sides
    els.swapBtn.addEventListener('click', () => {
      const tmpText = els.leftTextarea.value;
      const tmpName = els.leftFileName.value;
      els.leftTextarea.value = els.rightTextarea.value;
      els.leftFileName.value = els.rightFileName.value;
      els.rightTextarea.value = tmpText;
      els.rightFileName.value = tmpName;
      state.mergeChoices = {};
      recomputeAndRender();
      showToast('Swapped Left and Right sides');
    });

    // Clear both
    els.clearBtn.addEventListener('click', () => {
      els.leftTextarea.value = '';
      els.rightTextarea.value = '';
      state.mergeChoices = {};
      state.activeHunkCursor = -1;
      recomputeAndRender();
      showToast('Cleared both editors');
    });

    // Collapse / Expand editors
    els.toggleEditorsBtn.addEventListener('click', () => {
      state.editorsCollapsed = !state.editorsCollapsed;
      els.editorsGrid.classList.toggle('collapsed', state.editorsCollapsed);
      els.toggleEditorsBtn.textContent = state.editorsCollapsed ? 'Expand Editors' : 'Collapse Editors';
      els.toggleEditorsBtn.setAttribute('aria-expanded', String(!state.editorsCollapsed));
    });

    // View mode switch
    els.viewModeSwitch.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-view]');
      if (!btn) return;
      state.viewMode = btn.dataset.view;
      els.viewModeSwitch.querySelectorAll('button').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      recomputeAndRender();
    });

    // Pre-processors
    els.optIgnoreWs.addEventListener('change', (e) => {
      state.options.ignoreWhitespace = e.target.checked;
      recomputeAndRender();
    });

    els.optIgnoreCase.addEventListener('change', (e) => {
      state.options.ignoreCase = e.target.checked;
      recomputeAndRender();
    });

    els.optJsonCanon.addEventListener('change', (e) => {
      state.options.canonicalizeJson = e.target.checked;
      state.mergeChoices = {};
      recomputeAndRender();
    });

    els.optSortLines.addEventListener('change', (e) => {
      state.options.sortLines = e.target.checked;
      state.mergeChoices = {};
      recomputeAndRender();
    });

    // Auto-mask toggle
    els.maskExportToggle.addEventListener('change', (e) => {
      state.maskSecretsOnExport = e.target.checked;
      if (state.viewMode === 'merge') updateMergedPreview();
    });

    // Hunk navigation
    els.prevHunkBtn.addEventListener('click', () => {
      focusHunk(state.activeHunkCursor <= 0 ? (lastDiff ? lastDiff.stats.hunks - 1 : 0) : state.activeHunkCursor - 1);
    });

    els.nextHunkBtn.addEventListener('click', () => {
      focusHunk(state.activeHunkCursor < 0 ? 0 : state.activeHunkCursor + 1);
    });

    // Interactive merge hunk clicks (delegated)
    els.diffOutputContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.merge-choice-btn');
      if (!btn) return;
      const hunkId = parseInt(btn.dataset.hunk, 10);
      const choice = btn.dataset.choice;
      state.mergeChoices[hunkId] = choice;

      const group = btn.parentElement;
      group.querySelectorAll('.merge-choice-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      updateMergedPreview();
    });

    // Bulk merge buttons
    els.keepAllLeftBtn.addEventListener('click', () => {
      if (!lastDiff) return;
      for (let i = 0; i < lastDiff.stats.hunks; i++) state.mergeChoices[i] = 'left';
      renderMergeView(lastDiff);
      showToast('Selected Left for all hunks');
    });

    els.keepAllRightBtn.addEventListener('click', () => {
      if (!lastDiff) return;
      for (let i = 0; i < lastDiff.stats.hunks; i++) state.mergeChoices[i] = 'right';
      renderMergeView(lastDiff);
      showToast('Selected Right for all hunks');
    });

    // Export .patch
    function buildCurrentPatch() {
      return DE.generateUnifiedPatch(
        lastDiff,
        els.leftFileName.value.trim() || 'original',
        els.rightFileName.value.trim() || 'modified',
        state.maskSecretsOnExport,
        3
      );
    }

    els.copyPatchBtn.addEventListener('click', () => {
      if (!lastDiff) return;
      const patch = buildCurrentPatch();
      copyToClipboard(patch, state.maskSecretsOnExport ? 'masked .patch' : 'unified .patch');
    });

    els.downloadPatchBtn.addEventListener('click', () => {
      if (!lastDiff) return;
      const patch = buildCurrentPatch();
      const base = (els.rightFileName.value.trim() || 'changes').replace(/[^a-zA-Z0-9._-]/g, '_');
      downloadFile(patch, `${base}.patch`, 'text/x-diff;charset=utf-8');
    });

    // Export merged output
    els.copyMergedBtn.addEventListener('click', () => {
      if (!lastDiff) return;
      const merged = DE.buildMergedText(lastDiff.blocks, state.mergeChoices, state.maskSecretsOnExport);
      copyToClipboard(merged, 'merged output');
    });

    els.downloadMergedBtn.addEventListener('click', () => {
      if (!lastDiff) return;
      const merged = DE.buildMergedText(lastDiff.blocks, state.mergeChoices, state.maskSecretsOnExport);
      const name = (els.rightFileName.value.trim() || 'merged.txt').replace(/[^a-zA-Z0-9._-]/g, '_');
      downloadFile(merged, `merged-${name}`, 'text/plain;charset=utf-8');
    });
  }

  // Initialize with preloaded .env Production Config Diff preset
  bindEvents();
  loadPreset('env');
})();
