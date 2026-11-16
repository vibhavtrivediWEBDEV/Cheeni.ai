/**
 * Diagram Viewer Component
 * Renders Mermaid diagrams for SmartyAI chat responses.
 * Mirrors the Code Viewer API so renderParsedResponse can call it conditionally.
 * Safe: renders Mermaid-generated SVG but does not execute any inline script.
 */

class DiagramViewer {
  /**
   * Create a diagram viewer instance.
   * @param {Object} options - Configuration options.
   */
  constructor(options = {}) {
    this.theme = options.theme || 'dark';
    this.mermaidLoaded = false;
    this.mermaidLoadingPromise = null;
    this.currentZoom = 1;
    this.minZoom = 0.4;
    this.maxZoom = 3;
    this.injectMermaid();
  }

  /**
   * Inject Mermaid.js library if not already present.
   * Uses the CDN build for simplicity; Mermaid is renderer-only.
   */
  async injectMermaid() {
    // Avoid double-injection
    if (document.querySelector('script[src*="mermaid"]')) {
      this.mermaidLoaded = !!(window.mermaid);
      if (this.mermaidLoaded) {
        this.initializeMermaid();
      }
      return;
    }

    const scriptId = 'mermaid-js-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js';
      script.async = true;
      this.mermaidLoadingPromise = new Promise((resolve, reject) => {
        script.onload = () => {
          this.mermaidLoaded = true;
          this.initializeMermaid();
          console.log('✅ Mermaid loaded');
          resolve();
        };
        script.onerror = () => {
          console.error('❌ Failed to load Mermaid');
          resolve(); // Resolve anyway; render() will show graceful error.
        };
      });
      document.head.appendChild(script);
    }
  }

  /**
   * Initialize Mermaid configuration for the dark glassmorphism theme.
   */
  initializeMermaid() {
    if (!window.mermaid) return;
    window.mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'loose',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif',
      themeVariables: {
        darkMode: true,
        background: '#0d0d0f',
        primaryColor: 'rgba(201, 162, 75, 0.28)',
        primaryTextColor: 'rgba(237, 234, 227, 0.9)',
        primaryBorderColor: 'rgba(201, 162, 75, 0.5)',
        lineColor: 'rgba(201, 162, 75, 0.6)',
        secondaryColor: 'rgba(201, 162, 75, 0.12)',
        tertiaryColor: 'rgba(201, 162, 75, 0.06)'
      },
      flowchart: {
        curve: 'basis',
        padding: 14,
        nodeSpacing: 28,
        rankSpacing: 44
      },
      sequence: {
        mirrorActors: false,
        bottomMarginAdj: 1,
        actorMargin: 40,
        boxMargin: 10
      }
    });
  }

  /**
   * Render a Mermaid diagram block.
   * @param {string} mermaidSource - Mermaid source code.
   * @param {boolean} incomplete - Whether the block is incomplete (streaming).
   * @returns {HTMLElement} - Diagram viewer element.
   */
  render(mermaidSource, incomplete = false) {
    const container = document.createElement('div');
    container.className = 'diagram-viewer';
    if (incomplete) {
      container.classList.add('incomplete');
    }

    const header = document.createElement('div');
    header.className = 'diagram-viewer-header';

    const typeLabel = document.createElement('div');
    typeLabel.className = 'diagram-type-label';
    const diagramType = this.detectDiagramType(mermaidSource);
    typeLabel.textContent = diagramType ? `${diagramType} diagram` : 'DIAGRAM';

    const toolbar = document.createElement('div');
    toolbar.className = 'diagram-toolbar';

    const zoomInBtn = this.createToolbarButton('+', 'Zoom in');
    const zoomOutBtn = this.createToolbarButton('–', 'Zoom out');
    const zoomLevel = document.createElement('span');
    zoomLevel.className = 'diagram-zoom-level';
    zoomLevel.textContent = '100%';
    const fitBtn = this.createToolbarButton('Fit', 'Fit to view');
    const fullscreenBtn = this.createToolbarButton('Expand', 'Fullscreen');
    const copyBtn = this.createToolbarButton('Copy', 'Copy Mermaid source');
    copyBtn.className += ' diagram-copy-btn';

    const diagramContainer = document.createElement('div');
    diagramContainer.className = 'diagram-container';
    const diagramSvgWrapper = document.createElement('div');
    diagramSvgWrapper.className = 'diagram-svg-wrapper';

    // Update zoom level display
    const updateZoomLevel = () => {
      zoomLevel.textContent = `${Math.round(this.currentZoom * 100)}%`;
    };

    // Initial render
    const renderDiagram = async (resolveLoad = false) => {
      if (!mermaidSource || !mermaidSource.trim()) {
        diagramSvgWrapper.innerHTML = '<div class="diagram-empty">No diagram source provided.</div>';
        return;
      }

      // Loading state
      diagramSvgWrapper.innerHTML = '<div class="diagram-loading"></div>';

      // Ensure Mermaid ready
      if (this.mermaidLoadingPromise) {
        await this.mermaidLoadingPromise;
      }

      if (!window.mermaid) {
        diagramSvgWrapper.innerHTML = '<div class="diagram-error">Mermaid is not available. Could not render diagram.</div>';
        return;
      }

      const sanitizedSource = String(mermaidSource).trim();
      const uniqueId = `diagram-${Date.now()}-${Math.random().toString(16).slice(8)}`;

      try {
        const valid = await window.mermaid.parse(sanitizedSource, { suppressErrors: true });
        if (!valid) throw new Error('Check the diagram source and try again.');
        const { svg } = await window.mermaid.render(uniqueId, sanitizedSource);
        if (/Syntax error in text|mermaid version \d/i.test(svg)) {
          throw new Error('Invalid Mermaid syntax. Check the diagram source and try again.');
        }
        diagramSvgWrapper.innerHTML = svg;
        // Ensure SVG does not carry any script-executing attributes.
        const svgEl = diagramSvgWrapper.querySelector('svg');
        if (svgEl) {
          svgEl.removeAttribute('onload');
          svgEl.querySelectorAll('script').forEach(s => s.remove());
        }
      } catch (err) {
        const error = document.createElement('div');
        error.className = 'diagram-error';
        error.textContent = 'Invalid Mermaid syntax. Check the diagram source and try again.';
        diagramSvgWrapper.replaceChildren(error);
      }
    };

    renderDiagram();

    // Toolbar actions
    zoomInBtn.onclick = () => this.zoomIn(diagramContainer);
    zoomOutBtn.onclick = () => this.zoomOut(diagramContainer);
    fitBtn.onclick = () => this.fitToView(diagramContainer);
    fullscreenBtn.onclick = () => this.toggleFullscreen(container, diagramContainer, fullscreenBtn);
    copyBtn.onclick = (e) => {
      e.stopPropagation();
      this.copyToClipboard(mermaidSource, copyBtn);
    };

    toolbar.appendChild(zoomInBtn);
    toolbar.appendChild(zoomOutBtn);
    toolbar.appendChild(zoomLevel);
    toolbar.appendChild(fitBtn);
    toolbar.appendChild(fullscreenBtn);
    toolbar.appendChild(copyBtn);

    header.appendChild(typeLabel);
    header.appendChild(toolbar);

    diagramContainer.appendChild(diagramSvgWrapper);
    container.appendChild(header);
    container.appendChild(diagramContainer);

    // Store zoom level update function on container for access from zoom methods
    container.updateZoomLevel = updateZoomLevel;

    // Add mouse wheel zoom support
    diagramContainer.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        if (e.deltaY < 0) {
          this.zoomIn(diagramContainer);
          updateZoomLevel();
        } else {
          this.zoomOut(diagramContainer);
          updateZoomLevel();
        }
      }
    }, { passive: false });

    return container;
  }

  /**
   * Detect diagram type from Mermaid source (best-effort).
   * @param {string} src - Mermaid source.
   * @returns {string|null} - Diagram type label.
   */
  detectDiagramType(src) {
    if (!src) return null;
    const s = src.trim().split('\n')[0].toLowerCase();
    if (!s) return null;

    if (s.startsWith('flowchart') || s.startsWith('graph')) return 'Flowchart';
    if (s.startsWith('sequencediagram')) return 'Sequence';
    if (s.startsWith('classdiagram')) return 'Class';
    if (s.startsWith('statediagram')) return 'State';
    if (s.startsWith('erdiagram')) return 'ER';
    if (s.startsWith('journey')) return 'Journey';
    if (s.startsWith('gantt')) return 'Gantt';
    if (s.startsWith('pie')) return 'Pie';
    if (s.startsWith('mindmap')) return 'Mindmap';
    if (s.startsWith('gitgraph')) return 'Git';
    return null;
  }

  /**
   * Create a toolbar button.
   * @param {string} text - Button text.
   * @param {string} title - Tooltip.
   * @returns {HTMLButtonElement}
   */
  createToolbarButton(text, title) {
    const btn = document.createElement('button');
    btn.className = 'diagram-toolbar-btn';
    btn.textContent = text;
    btn.title = title;
    btn.setAttribute('type', 'button');
    return btn;
  }

  /**
   * Zoom in.
   */
  zoomIn(container) {
    if (!container) return;
    const wrapper = container.querySelector('.diagram-svg-wrapper');
    if (!wrapper) return;
    this.currentZoom = Math.min(this.maxZoom, this.currentZoom * 1.3);
    wrapper.style.transform = `scale(${this.currentZoom})`;
    wrapper.style.transformOrigin = 'center center';
    wrapper.style.transition = 'transform 0.15s ease';
    if (container.updateZoomLevel) container.updateZoomLevel();
  }

  /**
   * Zoom out.
   */
  zoomOut(container) {
    if (!container) return;
    const wrapper = container.querySelector('.diagram-svg-wrapper');
    if (!wrapper) return;
    this.currentZoom = Math.max(this.minZoom, this.currentZoom / 1.3);
    wrapper.style.transform = `scale(${this.currentZoom})`;
    wrapper.style.transformOrigin = 'center center';
    wrapper.style.transition = 'transform 0.15s ease';
    if (container.updateZoomLevel) container.updateZoomLevel();
  }

  /**
   * Fit diagram to view.
   */
  fitToView(container) {
    if (!container) return;
    const wrapper = container.querySelector('.diagram-svg-wrapper');
    if (!wrapper) return;
    wrapper.style.transform = 'scale(1)';
    wrapper.style.transition = 'transform 0.15s ease';
    this.currentZoom = 1;
    if (container.updateZoomLevel) container.updateZoomLevel();
  }

  /**
   * Toggle fullscreen mode.
   */
  toggleFullscreen(container, diagramContainer, fullscreenBtn) {
    if (!diagramContainer.classList.contains('fullscreen')) {
      diagramContainer.classList.add('fullscreen');
      fullscreenBtn.textContent = 'Exit';

      // Add close button
      if (!document.querySelector('.diagram-fullscreen-close')) {
        const closeBtn = document.createElement('button');
        closeBtn.className = 'diagram-fullscreen-close';
        closeBtn.textContent = 'Close';
        closeBtn.setAttribute('type', 'button');
        closeBtn.onclick = () => {
          diagramContainer.classList.remove('fullscreen');
          fullscreenBtn.textContent = 'Expand';
          if (closeBtn.parentNode) closeBtn.parentNode.removeChild(closeBtn);
          container.style.width = '';
        };
        document.body.appendChild(closeBtn);
      }
    } else {
      diagramContainer.classList.remove('fullscreen');
      fullscreenBtn.textContent = 'Expand';
      const closeBtn = document.querySelector('.diagram-fullscreen-close');
      if (closeBtn && closeBtn.parentNode) {
        closeBtn.parentNode.removeChild(closeBtn);
      }
    }
  }

  /**
   * Copy Mermaid source to clipboard.
   */
  async copyToClipboard(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      const originalText = button.textContent;
      button.textContent = 'Copied!';
      button.classList.add('copied');
      setTimeout(() => {
        button.textContent = originalText;
        button.classList.remove('copied');
      }, 2000);
    } catch (err) {
      console.error('Copy failed', err);
    }
  }

  /**
   * Escape HTML for error messages.
   */
  escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>'"]/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[c]));
  }
}

// Export for Electron renderer pages.
if (typeof window !== 'undefined') {
  window.DiagramViewer = DiagramViewer;
}

if (typeof module !== 'undefined') {
  module.exports = DiagramViewer;
}
