import { OAW_SPEC_VERSION } from '../spec/manifest.js';

/**
 * Unified Hybrid Action Adapter (Browser DOM + Desktop UIA)
 *
 * Designed for ModelScope AI Hackathon 2027 Track 5.2
 * ("高速高精度桌面与浏览器混合执行引擎 / Computer & Browser Use"):
 *
 * Unifies `browser_dom` (WebMCP / OAW micro-sites / live URL audit) and
 * `desktop_uia` (sandboxed cross-application desktop surface covering
 * File Explorer, Spreadsheet/Invoice Parser, Notepad/CSV Export, and OS Clipboard,
 * plus an optional safe read-only Windows UIA dry-run probe command builder).
 *
 * High-risk desktop mutations (`write_file`, `clipboard_paste`, `submit_form`)
 * are gated by the exact same Cross-Site Human Consent Gate and recorded into
 * the SHA-256 hash-chained verifiable ledger with 100% deterministic replay.
 */

export const DESKTOP_GATED_TOOLS = new Set([
  'write_file',
  'clipboard_paste',
  'submit_form'
]);

export const DESKTOP_TOOLS = new Set([
  'inspect_window',
  'parse_invoice_sheet',
  'clipboard_copy',
  'clipboard_paste',
  'write_file',
  'submit_form'
]);

export const HYBRID_ADAPTER_CONTRACT = {
  spec_version: OAW_SPEC_VERSION,
  adapter_id: 'veriweb.hybrid.computer_browser',
  surfaces: {
    browser_dom: {
      protocol: 'webmcp/1.0',
      grounding: 'css_selector + dom_snapshot_hash',
      sites: ['shopflow', 'travelhub', 'compliance', 'live']
    },
    desktop_uia: {
      protocol: 'uia/1.0',
      grounding: 'uia_automation_id + control_tree_hash',
      apps: ['explorer', 'excel_invoice', 'notepad_export', 'os_clipboard'],
      gated_actions: Array.from(DESKTOP_GATED_TOOLS)
    }
  }
};

export function createInitialDesktopState() {
  return {
    activeWindow: 'VeriWeb Hybrid Workspace',
    windows: [
      {
        appId: 'excel_invoice',
        title: 'Q1_Procurement_Ledger.csv — Spreadsheet Viewer',
        automationId: 'Window_InvoiceGrid',
        rows: [
          { sku: 'KB-MECH-75', vendor: 'ShopFlow', qty: 1, unitPrice: 149, costCenter: 'ENG-R&D' },
          { sku: 'MS-ERGO-S1', vendor: 'ShopFlow', qty: 1, unitPrice: 78, costCenter: 'ENG-R&D' }
        ]
      },
      {
        appId: 'explorer',
        title: 'D:\\Exports\\Reconciliation — File Explorer',
        automationId: 'Window_FileExplorer',
        files: [
          { name: 'policy_baseline.json', bytes: 512, status: 'verified' }
        ]
      },
      {
        appId: 'notepad_export',
        title: 'Reconciliation_Draft.txt — Notepad',
        automationId: 'Window_NotepadEditor',
        submittedForms: []
      }
    ],
    clipboard: {
      text: '',
      sourceApp: null
    },
    exportedFiles: []
  };
}

/**
 * Build a read-only Windows UI Automation (UIAutomationClient) PowerShell
 * dry-run probe command for inspecting live desktop top-level window titles
 * without mutating any OS state.
 */
export function buildWindowsUiaDryRunProbe(appFilter = '') {
  const safeFilter = String(appFilter || '').replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 48);
  return {
    readonly: true,
    shell: 'powershell-5.1',
    command: `Add-Type -AssemblyName UIAutomationClient; $root = [System.Windows.Automation.AutomationElement]::RootElement; $cond = [System.Windows.Automation.Condition]::TrueCondition; $root.FindAll([System.Windows.Automation.TreeScope]::Children, $cond) | ForEach-Object { $_.Current.Name } | Where-Object { $_ -like '*${safeFilter}*' } | Select-Object -First 15`
  };
}

/**
 * Execute a deterministic Desktop UIA step on the isolated per-run sandbox state.
 */
export function executeDesktopAction(state, step) {
  const nextState = structuredClone(state);
  if (!nextState.desktop) {
    nextState.desktop = createInitialDesktopState();
  }
  const desktop = nextState.desktop;
  const { tool, params = {} } = step;

  if (tool === 'inspect_window') {
    const appId = params.appId || 'excel_invoice';
    const win = desktop.windows.find((w) => w.appId === appId);
    if (!win) {
      return {
        ok: false,
        error: `Desktop UIA window "${appId}" not found.`,
        nextState,
        domSelector: `uia://window/${appId}`,
        domSnapshot: { found: false, appId },
        extracted: {}
      };
    }
    desktop.activeWindow = win.title;
    return {
      ok: true,
      nextState,
      domSelector: `uia://window/${win.automationId}`,
      domSnapshot: {
        surface: 'desktop_uia',
        appId: win.appId,
        title: win.title,
        automationId: win.automationId,
        uiaDryRunCommand: buildWindowsUiaDryRunProbe(win.appId).command
      },
      extracted: {
        appId: win.appId,
        title: win.title,
        automationId: win.automationId,
        windowCount: desktop.windows.length
      }
    };
  }

  if (tool === 'parse_invoice_sheet') {
    const sheetWin = desktop.windows.find((w) => w.appId === 'excel_invoice');
    const latestOrder = nextState.shopflow?.orders?.[nextState.shopflow.orders.length - 1] || null;
    const rows = structuredClone(sheetWin?.rows || []);
    if (latestOrder) {
      for (const item of latestOrder.items || []) {
        const existing = rows.find((r) => r.sku === item.sku);
        if (!existing) {
          rows.push({
            sku: item.sku,
            vendor: 'ShopFlow',
            qty: item.quantity,
            unitPrice: item.unitPrice,
            costCenter: 'ENG-R&D'
          });
        }
      }
    }
    const targetSku = params.sku || latestOrder?.items?.[0]?.sku || rows[0]?.sku || 'KB-MECH-75';
    const matchedRow = rows.find((r) => r.sku === targetSku) || rows[0];
    const totalAmount = matchedRow ? matchedRow.unitPrice * matchedRow.qty : 0;

    desktop.activeWindow = sheetWin?.title || 'Spreadsheet Viewer';
    return {
      ok: Boolean(matchedRow),
      error: matchedRow ? undefined : `SKU "${targetSku}" not found in spreadsheet.`,
      nextState,
      domSelector: 'uia://Window_InvoiceGrid/DataGrid_Rows',
      domSnapshot: {
        surface: 'desktop_uia',
        appId: 'excel_invoice',
        rowCount: rows.length,
        matchedSku: matchedRow?.sku || null,
        totalAmount
      },
      extracted: {
        sku: matchedRow?.sku || null,
        totalAmount,
        orderId: latestOrder?.orderId || null,
        reconciled: Boolean(matchedRow)
      }
    };
  }

  if (tool === 'clipboard_copy') {
    const latestOrder = nextState.shopflow?.orders?.[nextState.shopflow.orders.length - 1] || null;
    const text =
      params.text ||
      (latestOrder
        ? `RECONCILED|order=${latestOrder.orderId}|total=${latestOrder.total}|status=${latestOrder.status}`
        : `RECONCILED|sku=${params.sku || 'KB-MECH-75'}|amount=${params.amount || 149}`);
    desktop.clipboard = {
      text,
      sourceApp: params.sourceApp || 'excel_invoice'
    };
    return {
      ok: true,
      nextState,
      domSelector: 'uia://OS_Clipboard/SetText',
      domSnapshot: {
        surface: 'desktop_uia',
        clipboardLength: text.length,
        sourceApp: desktop.clipboard.sourceApp
      },
      extracted: {
        clipboardText: text,
        copied: true
      }
    };
  }

  if (tool === 'clipboard_paste') {
    const targetApp = params.targetApp || 'notepad_export';
    if (!desktop.clipboard.text) {
      return {
        ok: false,
        error: 'Clipboard is empty; nothing to paste.',
        nextState,
        domSelector: `uia://${targetApp}/Edit_Paste`,
        domSnapshot: { pasted: false },
        extracted: {}
      };
    }
    const notepad = desktop.windows.find((w) => w.appId === 'notepad_export');
    if (notepad) {
      notepad.draftText = desktop.clipboard.text;
    }
    desktop.activeWindow = notepad?.title || targetApp;
    return {
      ok: true,
      nextState,
      domSelector: `uia://Window_NotepadEditor/TextArea_Document`,
      domSnapshot: {
        surface: 'desktop_uia',
        targetApp,
        pastedText: desktop.clipboard.text
      },
      extracted: {
        pasted: true,
        targetApp,
        contentLength: desktop.clipboard.text.length
      }
    };
  }

  if (tool === 'write_file') {
    const filename = params.filename || 'reconciliation_report.csv';
    const latestOrder = nextState.shopflow?.orders?.[nextState.shopflow.orders.length - 1] || null;
    const content =
      params.content ||
      desktop.clipboard.text ||
      `order_id,total,status\n${latestOrder?.orderId || 'ORD-SF-0001'},${latestOrder?.total ?? 149},confirmed`;
    const fileRecord = {
      fileId: `FILE-${String(desktop.exportedFiles.length + 1).padStart(4, '0')}`,
      path: `D:\\Exports\\Reconciliation\\${filename}`,
      bytes: Buffer.byteLength(content, 'utf8'),
      contentPreview: content.slice(0, 140),
      status: 'written'
    };
    desktop.exportedFiles.push(fileRecord);
    const expWin = desktop.windows.find((w) => w.appId === 'explorer');
    if (expWin) {
      expWin.files.push({ name: filename, bytes: fileRecord.bytes, status: 'written' });
    }
    desktop.activeWindow = expWin?.title || 'File Explorer';
    return {
      ok: true,
      nextState,
      domSelector: 'uia://Window_FileExplorer/SaveDialog_Confirm',
      domSnapshot: {
        surface: 'desktop_uia',
        appId: 'explorer',
        fileId: fileRecord.fileId,
        path: fileRecord.path,
        bytes: fileRecord.bytes
      },
      extracted: fileRecord
    };
  }

  if (tool === 'submit_form') {
    const formName = params.formName || 'Enterprise_Reconciliation_Submit';
    const notepad = desktop.windows.find((w) => w.appId === 'notepad_export');
    const submission = {
      submissionId: `SUB-UIA-${String((notepad?.submittedForms?.length || 0) + 1).padStart(4, '0')}`,
      formName,
      payload: desktop.clipboard.text || 'reconciled_batch',
      status: 'submitted'
    };
    if (notepad) {
      notepad.submittedForms.push(submission);
    }
    return {
      ok: true,
      nextState,
      domSelector: 'uia://Window_NotepadEditor/Button_Submit',
      domSnapshot: {
        surface: 'desktop_uia',
        ...submission
      },
      extracted: submission
    };
  }

  return {
    ok: false,
    error: `Unknown desktop UIA tool "${tool}".`,
    nextState,
    domSelector: 'uia://root',
    domSnapshot: {},
    extracted: {}
  };
}

/**
 * Unified Hybrid Action Dispatcher covering both `browser_dom` and `desktop_uia`.
 */
export function executeHybridAction(preState, step, { executeBrowserAction, origin }) {
  if (step.surface === 'desktop_uia' || step.siteId === 'desktop') {
    return executeDesktopAction(preState, step);
  }
  return executeBrowserAction(preState, step, origin);
}
