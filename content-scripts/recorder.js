/**
 * Content script for recording user interactions in the browser.
 * This is injected into pages during recording sessions.
 */

(function() {
  // Prevent duplicate injection
  if (window.__workflowRecorderInjected) return;
  window.__workflowRecorderInjected = true;

  console.log('[Workflow Recorder] Content script loaded');

  // ========================
  // Element Selector Utils
  // ========================

  function getXPath(element) {
    if (!element) return '';
    if (element.id) return `//*[@id="${element.id}"]`;
    
    const parts = [];
    let current = element;
    
    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let index = 1;
      let sibling = current.previousElementSibling;
      
      while (sibling) {
        if (sibling.tagName === current.tagName) index++;
        sibling = sibling.previousElementSibling;
      }
      
      const tagName = current.tagName.toLowerCase();
      const part = index > 1 ? `${tagName}[${index}]` : tagName;
      parts.unshift(part);
      current = current.parentElement;
    }
    
    return '/' + parts.join('/');
  }

  function getCssSelector(element) {
    if (!element) return '';
    if (element.id) return `#${CSS.escape(element.id)}`;
    
    const parts = [];
    let current = element;
    
    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let selector = current.tagName.toLowerCase();
      
      if (current.id) {
        selector = `#${CSS.escape(current.id)}`;
        parts.unshift(selector);
        break;
      }
      
      if (current.className && typeof current.className === 'string') {
        const classes = current.className.trim().split(/\s+/).filter(c => c && !c.includes(':'));
        if (classes.length) {
          selector += '.' + classes.slice(0, 2).map(c => CSS.escape(c)).join('.');
        }
      }
      
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(c => c.tagName === current.tagName);
        if (siblings.length > 1) {
          const index = siblings.indexOf(current) + 1;
          selector += `:nth-of-type(${index})`;
        }
      }
      
      parts.unshift(selector);
      current = current.parentElement;
    }
    
    return parts.join(' > ');
  }

  function getElementSelector(element) {
    if (!element) {
      return { xpath: '', css: '', attributes: {} };
    }

    const attrs = {};
    for (const attr of Array.from(element.attributes || [])) {
      if (['id', 'name', 'type', 'placeholder', 'aria-label', 'role', 'href', 'src'].includes(attr.name)) {
        attrs[attr.name] = attr.value;
      }
    }

    return {
      xpath: getXPath(element),
      css: getCssSelector(element),
      text: element.textContent?.trim().slice(0, 100),
      ariaLabel: element.getAttribute('aria-label'),
      role: element.getAttribute('role') || element.role,
      id: element.id,
      className: element.className,
      tagName: element.tagName?.toLowerCase(),
      attributes: attrs,
    };
  }

  // ========================
  // Event Sending
  // ========================

  function sendEvent(type, target, data) {
    if (typeof window.__workflowRecorderCallback === 'function') {
      window.__workflowRecorderCallback({
        type,
        target: target ? getElementSelector(target) : { xpath: '', css: '', attributes: {} },
        data,
      });
    }
  }

  // ========================
  // Event Listeners
  // ========================

  // Click events
  document.addEventListener('click', (e) => {
    const target = e.target;
    sendEvent('click', target, {
      x: e.clientX,
      y: e.clientY,
      button: e.button,
      pageX: e.pageX,
      pageY: e.pageY,
    });
  }, true);

  // Double click
  document.addEventListener('dblclick', (e) => {
    sendEvent('dblclick', e.target, {
      x: e.clientX,
      y: e.clientY,
    });
  }, true);

  // Right click / context menu
  document.addEventListener('contextmenu', (e) => {
    sendEvent('contextmenu', e.target, {
      x: e.clientX,
      y: e.clientY,
    });
  }, true);

  // Input events (debounced)
  let inputTimeout;
  document.addEventListener('input', (e) => {
    const target = e.target;
    clearTimeout(inputTimeout);
    inputTimeout = setTimeout(() => {
      const value = target.type === 'password' ? '***' : target.value;
      sendEvent('input', target, {
        value,
        inputType: target.type,
        isContentEditable: target.isContentEditable,
      });
    }, 300);
  }, true);

  // Change events (for selects, checkboxes, radios)
  document.addEventListener('change', (e) => {
    const target = e.target;
    
    if (target.tagName === 'SELECT') {
      sendEvent('select', target, {
        value: target.value,
        text: target.options[target.selectedIndex]?.text,
        selectedIndex: target.selectedIndex,
      });
    } else if (target.type === 'checkbox') {
      sendEvent('checkbox', target, {
        checked: target.checked,
      });
    } else if (target.type === 'radio') {
      sendEvent('radio', target, {
        checked: target.checked,
        value: target.value,
      });
    }
  }, true);

  // Keydown events (for special keys)
  document.addEventListener('keydown', (e) => {
    const specialKeys = ['Enter', 'Tab', 'Escape', 'Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    const hasModifier = e.ctrlKey || e.metaKey || e.altKey;
    
    if (specialKeys.includes(e.key) || hasModifier) {
      sendEvent('keypress', e.target, {
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
      });
    }
  }, true);

  // Scroll events (throttled)
  let scrollTimeout;
  let lastScrollY = window.scrollY;
  let lastScrollX = window.scrollX;
  
  window.addEventListener('scroll', () => {
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      sendEvent('scroll', null, {
        x: window.scrollX,
        y: window.scrollY,
        deltaX: window.scrollX - lastScrollX,
        deltaY: window.scrollY - lastScrollY,
      });
      lastScrollY = window.scrollY;
      lastScrollX = window.scrollX;
    }, 200);
  }, true);

  // Focus events
  document.addEventListener('focus', (e) => {
    if (e.target.tagName && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      sendEvent('focus', e.target, {});
    }
  }, true);

  // Blur events
  document.addEventListener('blur', (e) => {
    if (e.target.tagName && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      sendEvent('blur', e.target, {});
    }
  }, true);

  // Form submit
  document.addEventListener('submit', (e) => {
    sendEvent('submit', e.target, {
      action: e.target.action,
      method: e.target.method,
    });
  }, true);

  // Copy/Cut/Paste
  document.addEventListener('copy', (e) => {
    sendEvent('copy', e.target, {});
  }, true);

  document.addEventListener('cut', (e) => {
    sendEvent('cut', e.target, {});
  }, true);

  document.addEventListener('paste', (e) => {
    sendEvent('paste', e.target, {
      // Don't capture clipboard data for privacy
    });
  }, true);

  // Drag and drop
  document.addEventListener('dragstart', (e) => {
    sendEvent('dragstart', e.target, {});
  }, true);

  document.addEventListener('drop', (e) => {
    sendEvent('drop', e.target, {
      x: e.clientX,
      y: e.clientY,
    });
  }, true);

  // ========================
  // Mutation Observer for dynamic content
  // ========================

  const observer = new MutationObserver((mutations) => {
    // Could track DOM changes here if needed
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: false,
  });

  console.log('[Workflow Recorder] Event listeners attached');
})();
