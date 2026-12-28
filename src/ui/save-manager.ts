import type { EventBus } from '../core/event-bus';
import type { SaveRepository } from '../core/save-repository';
import type { GameEventMap, GameState } from '../types/game';
import { vtIcon } from './icons';

export interface SaveManagerHooks {
  getState: () => GameState;
  applyState: (nextState: GameState) => void;
  requestReset: () => void;
}

function fmtTime(ms: number): string {
  if (!ms) return '未知时间';
  try {
    return new Date(ms).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '未知时间';
  }
}

export function mountSaveManagerUI(
  saveRepo: SaveRepository,
  bus: EventBus<GameEventMap>,
  hooks: SaveManagerHooks,
) {
  const modal = document.getElementById('saveModal');
  const body = document.getElementById('saveModalBody');
  const closeBtn = document.getElementById('btnCloseSave');
  const fileInput = document.getElementById('saveFileInput') as HTMLInputElement | null;

  let pendingImportState: GameState | null = null;
  let pendingImportNote = '';

  function close() {
    pendingImportState = null;
    pendingImportNote = '';
    modal?.classList.remove('show');
  }

  function render() {
    if (!body) return;
    const backups = saveRepo.listBackups();
    const cur = hooks.getState();

    const backupRows = backups.length
      ? backups
          .map(b => {
            if (!b.valid) {
              return `<div class="sm-row sm-invalid"><span>${b.label}</span><span class="sm-meta">校验失败</span></div>`;
            }
            return `
              <div class="sm-row">
                <div>
                  <div class="sm-lbl">${b.label}</div>
                  <div class="sm-meta">第 ${b.day} 天 · ${b.pop} 人 · ${b.caps} 瓶盖 · ${fmtTime(b.savedAt)}</div>
                </div>
                <button class="insp-btn sm-restore" data-slot="${b.slot}">恢复</button>
              </div>
            `;
          })
          .join('')
      : `<div class="sm-empty">暂无历史备份（进行重要操作或每 5 分钟会自动轮转备份）。</div>`;

    const confirmBlock = pendingImportState
      ? `
        <div class="sm-confirm">
          <div style="font-weight:800;color:var(--amber);margin-bottom:4px">确认覆盖当前存档？</div>
          <div class="sm-meta" style="margin-bottom:8px">${pendingImportNote}</div>
          <div class="insp-btns">
            <button class="insp-btn" id="smCancelImport">取消</button>
            <button class="insp-btn danger" id="smConfirmImport">确认导入并覆盖</button>
          </div>
        </div>
      `
      : '';

    body.innerHTML = `
      <div class="sm-summary">
        当前存档：<b>第 ${Math.max(1, Number(cur?.day || 1))} 天</b> · 居民 <b>${cur?.dwellers?.length || 0}</b> · 瓶盖 <b>${Math.floor(cur?.caps || 0)}</b>
      </div>
      <div class="insp-btns" style="margin:8px 0">
        <button class="insp-btn" id="smBtnExport">${vtIcon('download')} 导出 JSON 存档</button>
        <button class="insp-btn warn" id="smBtnImport">${vtIcon('upload')} 导入 JSON 存档</button>
        <button class="insp-btn" id="smBtnBackupNow">${vtIcon('save')} 立即保存并备份</button>
      </div>
      ${confirmBlock}
      <div class="sm-sec-title">自动滚动备份与快照</div>
      <div class="sm-list">${backupRows}</div>
      <div class="sm-footer">
        <button class="insp-btn danger" id="smBtnReset">${vtIcon('undo')} 清空并重新开始</button>
      </div>
    `;

    body.querySelector('#smBtnExport')?.addEventListener('click', () => {
      try {
        const json = saveRepo.exportJson(hooks.getState());
        const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vault42-save-day${Math.max(1, Number(hooks.getState().day || 1))}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        bus.emit('sfx', { name: 'collect' });
        bus.emit('toast', { text: '存档已导出为校验 JSON 文件', kind: 'info' });
      } catch {
        bus.emit('sfx', { name: 'error' });
        bus.emit('toast', { text: '导出失败，请重试', kind: 'danger' });
      }
    });

    body.querySelector('#smBtnImport')?.addEventListener('click', () => {
      fileInput?.click();
    });

    body.querySelector('#smBtnBackupNow')?.addEventListener('click', () => {
      const ok = saveRepo.saveImmediate(hooks.getState(), true);
      if (ok) {
        bus.emit('sfx', { name: 'click' });
        bus.emit('toast', { text: '已立即保存并写入备份槽', kind: 'info' });
      } else {
        bus.emit('sfx', { name: 'error' });
        bus.emit('toast', { text: '保存失败（本地存储可能已满）', kind: 'danger' });
      }
      render();
    });

    body.querySelector('#smBtnReset')?.addEventListener('click', () => {
      close();
      hooks.requestReset();
    });

    body.querySelectorAll('.sm-restore').forEach(btn => {
      btn.addEventListener('click', () => {
        const slot = (btn as HTMLElement).dataset.slot || '';
        const restored = saveRepo.restoreBackup(slot);
        if (!restored) {
          bus.emit('sfx', { name: 'error' });
          bus.emit('toast', { text: '该备份无法恢复或已损坏', kind: 'danger' });
          return;
        }
        saveRepo.saveImmediate(hooks.getState(), true);
        hooks.applyState(restored);
        saveRepo.saveImmediate(restored);
        bus.emit('sfx', { name: 'upgrade' });
        bus.emit('toast', { text: '已从备份恢复存档！', kind: 'info' });
        close();
      });
    });

    body.querySelector('#smCancelImport')?.addEventListener('click', () => {
      pendingImportState = null;
      render();
    });

    body.querySelector('#smConfirmImport')?.addEventListener('click', () => {
      if (!pendingImportState) return;
      saveRepo.saveImmediate(hooks.getState(), true);
      hooks.applyState(pendingImportState);
      saveRepo.saveImmediate(pendingImportState);
      bus.emit('sfx', { name: 'upgrade' });
      bus.emit('toast', { text: '导入成功！当前存档已备份至历史槽位', kind: 'info' });
      close();
    });
  }

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const text = await file.text();
    const res = saveRepo.importJson(text);
    if (!res.ok) {
      bus.emit('sfx', { name: 'error' });
      bus.emit('toast', { text: `导入失败：${res.error}`, kind: 'danger' });
      return;
    }
    pendingImportState = res.state;
    const mig = res.migratedFrom ? `（将自动从 v${res.migratedFrom} 迁移至 v4）` : '';
    pendingImportNote = `第 ${Math.max(1, Number(res.state.day || 1))} 天 · ${res.state.dwellers.length} 名居民 · ${Math.floor(res.state.caps)} 瓶盖 ${mig}`;
    bus.emit('sfx', { name: 'click' });
    render();
  });

  closeBtn?.addEventListener('click', () => {
    bus.emit('sfx', { name: 'click' });
    close();
  });

  modal?.addEventListener('click', e => {
    if (e.target === modal) close();
  });

  return {
    open() {
      pendingImportState = null;
      render();
      modal?.classList.add('show');
    },
    close,
  };
}
