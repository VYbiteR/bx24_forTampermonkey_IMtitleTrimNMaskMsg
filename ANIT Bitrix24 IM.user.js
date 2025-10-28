// ==UserScript==
// @name         ANIT Битрикс24 чаты: обрезка названия и маскирование сообщения
// @namespace    https://anit.digital/
// @version      1.2.1
// @description  В списке диалогов: если это персональный чат (главный аватар с --user) — удаляется всё ДО первого пробела; иначе — всё ПОСЛЕ первого пробела. Сообщение заменяется на "ANIT". 
// @author       ANIT
// @match        *://*/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  const RECENT_LIST_ROOT_SELECTOR = '.bx-im-list-recent__container';
  const log = (...a) => { try { console.log('[ANIT TM]', ...a); } catch(_){} };

  // Проверяем ТОЛЬКО главный аватар строки (слева), игнорируя мини-аватар автора в превью
  function isPersonalRowByMainAvatar(titleEl) {
    const row = titleEl.closest('.bx-im-list-recent-item__container');
    if (!row) return false;

    const mainAvatar = row.querySelector('.bx-im-list-recent-item__avatar_container .bx-im-avatar__container');
    if (!mainAvatar) return false;

    const cls = mainAvatar.classList;
    // Любой спец-тип — точно не "персональный чат"
    if (
      cls.contains('--special') ||
      cls.contains('--sonetGroup') ||
      cls.contains('--chat') ||
      cls.contains('--crm') ||
      cls.contains('--bot') ||
      cls.contains('--videoconf') ||
      cls.contains('--support24Question')
    ) {
      return false;
    }

    // Персональный чат — у главного аватара есть --user
    if (cls.contains('--user')) return true;

    return false;
  }

  // Правило тримминга:
  // - персональный чат (--user на ГЛАВНОМ аватаре): удалить всё ДО первого пробела (оставить хвост)
  // - остальное (группы/сделки/проекты): удалить всё ПОСЛЕ первого пробела (оставить префикс, напр. "Группа:")
  function trimTitleNode(el) {
    if (!el) return;
    const original = (el.textContent || '').trim();
    if (!original) return;

    const parts = original.split(/\s+/);
    if (parts.length < 2) return; // нечего резать

    if (isPersonalRowByMainAvatar(el)) {
      // персональный чат: оставляем хвост после первого пробела
      const afterFirst = parts.slice(1).join(' ');
      if (afterFirst && el.textContent !== afterFirst) el.textContent = afterFirst;
    } else {
      // не персональный: оставляем префикс до первого пробела
      const firstToken = parts[0];
      if (firstToken && el.textContent !== firstToken) el.textContent = firstToken;
    }
  }

  function trimTitles(root = document) {
    const nodes = root.querySelectorAll('.bx-im-list-recent-item__container .bx-im-chat-title__text');
    nodes.forEach(trimTitleNode);
  }

  function replaceOnePreview(container) {
    const spans = Array.from(container.querySelectorAll('span'));
    let textSpan = spans.find((s) => s.childElementCount === 0) || spans.at(-1);
    if (textSpan && textSpan.textContent.trim() !== 'ANIT') {
      textSpan.textContent = 'ANIT';
    }
  }

  function replaceMessagePreviews(root = document) {
    const msgContainers = root.querySelectorAll('.bx-im-list-recent-item__message_text');
    msgContainers.forEach(replaceOnePreview);
  }

  function processAll(root = document) {
    const recentRoot = root.querySelector(RECENT_LIST_ROOT_SELECTOR) || root;
    trimTitles(recentRoot);
    replaceMessagePreviews(recentRoot);
  }

  // --- ожидание полной загрузки и появления контейнера ---
  function whenDocumentComplete() {
    return new Promise((resolve) => {
      if (document.readyState === 'complete') return resolve();
      const onReady = () => {
        if (document.readyState === 'complete') {
          window.removeEventListener('readystatechange', onReady, true);
          resolve();
        }
      };
      window.addEventListener('readystatechange', onReady, true);
    });
  }

  function waitForRecentRoot(timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const tryFind = () => {
        const el = document.querySelector(RECENT_LIST_ROOT_SELECTOR);
        if (el) return resolve(el);
        if (Date.now() - start > timeoutMs) return reject(new Error('recent root not found'));
        setTimeout(tryFind, 200);
      };
      tryFind();
    });
  }

  // --- наблюдатели и клики ---
  function initObservers() {
    const observer = new MutationObserver(() => queueMicrotask(() => processAll(document)));
    observer.observe(document.documentElement || document.body, { childList: true, subtree: true, attributes: true });
    setInterval(() => processAll(document), 1000);
  }

  function initClickHandlers(container) {
    container.addEventListener('click', (e) => {
      const title = e.target.closest('.bx-im-chat-title__text');
      if (title) { trimTitleNode(title); return; }
      const msg = e.target.closest('.bx-im-list-recent-item__message_text');
      if (msg) { replaceOnePreview(msg); return; }
    }, true);

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.altKey && (e.key === 'k' || e.key === 'к')) {
        processAll(document);
      }
    });
  }

  async function boot() {
    try {
      await whenDocumentComplete();
      const recentRoot = await waitForRecentRoot().catch(() => null);
      processAll(document);
      initObservers();
      if (recentRoot) initClickHandlers(recentRoot);
      else initClickHandlers(document);
    } catch (err) {
      processAll(document);
      initObservers();
      initClickHandlers(document);
    }
  }

  boot();
})();
