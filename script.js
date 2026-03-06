// helper: escape HTML
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Preenche o <select> de instrutores com uma lista de instrutores (só se houver > 0)
function fillInstrutorSelectOptions(instrutores) {
  const select = document.getElementById('planoInstrutorSelect');
  if (!select) return false;

  if (!Array.isArray(instrutores) || instrutores.length === 0) {
    select.innerHTML = '<option value="">Nenhum instrutor disponível</option>';
    select.disabled = true;
    return false;
  }

  // normalize entries to {id, nome}
  const normalized = instrutores.map(inst => ({
    id: inst.id ?? inst.Id ?? inst.instrutorId ?? inst.idInstrutor ?? inst.InstrutorId ?? inst.value ?? inst.ID ?? null,
    nome: inst.nome ?? inst.name ?? inst.Nome ?? inst.title ?? inst.valor ?? inst.label ?? 'Sem nome'
  })).filter(x => x.id != null);

  if (normalized.length === 0) {
    select.innerHTML = '<option value="">Nenhum instrutor disponível</option>';
    select.disabled = true;
    return false;
  }

  // ordenar por nome (locale pt-BR sensível a acentos)
  normalized.sort((a,b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR', { sensitivity: 'base' }));

  const opts = ['<option value="">Selecione um instrutor...</option>'];
  for (const inst of normalized) {
    opts.push(`<option value="${escapeHtml(String(inst.id))}">${escapeHtml(String(inst.nome))}</option>`);
  }

  select.innerHTML = opts.join('');
  select.disabled = false;
  return true;
}

// Load planos and render cards
async function loadPlanos() {
  const container = document.getElementById('listaPlanos');
  if (!container) return;

  container.classList.add('loading');
  container.innerHTML = '<div class="placeholder">Carregando planos...</div>';

  try {
    const resposta = await fetch('http://localhost:5265/api/PlanoTreinos');
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const dados = await resposta.json();

    // cache planos for reuse
    try { window.__latestPlanos = dados; } catch (e) { /* ignore */ }

    if (!Array.isArray(dados) || dados.length === 0) {
      container.classList.remove('loading');
      container.innerHTML = '<div class="placeholder">Nenhum plano encontrado.</div>';
      return;
    }

    const cards = dados.map(dado => {
      const find = (obj, candidates) => {
        for (const c of candidates) {
          if (Object.prototype.hasOwnProperty.call(obj, c) && obj[c] != null && String(obj[c]).toString().trim() !== '') return obj[c];
        }
        return undefined;
      };

      const firstStringField = obj => {
        for (const k of Object.keys(obj)) {
          const v = obj[k];
          if (typeof v === 'string' && v.trim() !== '') return v;
        }
        return undefined;
      };

      const formatValue = v => {
        if (v == null) return '';
        if (Array.isArray(v)) return v.map(item => escapeHtml(String(item))).join(', ');
        if (typeof v === 'object') return escapeHtml(JSON.stringify(v));
        return escapeHtml(String(v));
      };

      const nome = find(dado, ['nomePlano', 'nome', 'name', 'titulo', 'title']) || firstStringField(dado) || 'Plano sem nome';
      const descricao = find(dado, ['descricao', 'description', 'detalhes', 'descricaoPlano']) || '';
      const id = find(dado, ['idPlanoTreino', 'id', 'Id', 'ID', 'planoId']) || '';
      const nivel = find(dado, ['nivel', 'level']) || '';

      const usedKeys = new Set();
      ['nomePlano', 'nome', 'name', 'titulo', 'title', 'descricao', 'description', 'detalhes', 'descricaoPlano', 'idPlanoTreino', 'id', 'Id', 'ID', 'planoId', 'nivel', 'level'].forEach(k => usedKeys.add(k));

      const extras = Object.keys(dado)
        .filter(k => !usedKeys.has(k))
        .map(k => ({ key: k, value: dado[k] }));

      const extrasHtml = extras.length > 0 ? (
        `<div class="extras">
           ${extras.map(e => `<div class="card-detail"><strong>${escapeHtml(e.key)}:</strong> ${formatValue(e.value)}</div>`).join('')}
         </div>`
      ) : '';

      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start">
            <div style="flex:1; padding-right:10px">
              <div class="card-title">${escapeHtml(nome)}</div>
              ${descricao ? `<div class="card-detail" style="margin-top:6px">${escapeHtml(descricao)}</div>` : ''}
              ${extrasHtml}
            </div>
            <div style="text-align:right; min-width:90px" class="metadata">
              ${id ? `<div class="badge">#${escapeHtml(String(id))}</div>` : ''}
              ${nivel ? `<div class="card-detail" style="margin-top:8px">${escapeHtml(String(nivel))}</div>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    container.classList.remove('loading');
    container.innerHTML = cards;
    console.log('Planos carregados:', dados);
  } catch (erro) {
    console.error('Erro:', erro);
    container.classList.remove('loading');
    container.innerHTML = `<div class="placeholder error">Ocorreu um erro ao carregar os planos. (${escapeHtml(erro.message || String(erro))})</div>`;
  }
}

// Populate instrutor select by extracting IDs/objects from planos and fetching details by id
async function populateInstrutorSelect() {
  const select = document.getElementById('planoInstrutorSelect');
  if (!select) return;

  select.innerHTML = '<option value="">Carregando instrutores...</option>';
  select.disabled = false;

  const API_BASE = 'http://localhost:5265';

  // get planos from cache or fetch
  let planos = [];
  if (Array.isArray(window.__latestPlanos) && window.__latestPlanos.length > 0) planos = window.__latestPlanos;
  else {
    try {
      const r = await fetch(`${API_BASE}/api/PlanoTreinos`);
      if (r.ok) planos = await r.json();
    } catch (e) { planos = []; }
  }

  const isObject = v => v && typeof v === 'object' && !Array.isArray(v);
  const firstStringField = obj => { for (const k of Object.keys(obj)) { const v = obj[k]; if (typeof v === 'string' && v.trim() !== '') return v; } return null; };

  const candidates = new Map();
  const extractFromObj = (obj) => {
    if (!isObject(obj)) return;
    const id = obj.id ?? obj.Id ?? obj.instrutorId ?? obj.idInstrutor ?? obj.InstrutorId ?? obj.ID ?? null;
    const nome = obj.nome ?? obj.name ?? obj.Nome ?? obj.title ?? firstStringField(obj) ?? null;
    if (id != null) candidates.set(String(id), { id: String(id), nome });
  };
  const scan = (value) => {
    if (!value) return;
    if (isObject(value)) {
      extractFromObj(value);
      for (const k of Object.keys(value)) scan(value[k]);
    } else if (Array.isArray(value)) {
      for (const it of value) scan(it);
    }
  };

  if (Array.isArray(planos)) {
    for (const p of planos) {
      scan(p);
      for (const k of Object.keys(p)) {
        if (/instrutor/i.test(k)) {
          const v = p[k];
          if (typeof v === 'number' && Number.isInteger(v)) candidates.set(String(v), { id: String(v) });
          else if (typeof v === 'string' && /^\d+$/.test(v.trim())) candidates.set(String(v.trim()), { id: String(v.trim()) });
        }
      }
    }
  }

  if (candidates.size === 0) {
    select.innerHTML = '<option value="">Nenhum instrutor disponível</option>';
    select.disabled = true;
    return;
  }

  const resolved = [];
  for (const [id, info] of candidates) {
    try {
      const r = await fetch(`${API_BASE}/api/Instrutores/${encodeURIComponent(id)}`);
      if (!r.ok) continue;
      const obj = await r.json();
      const inst = (obj && obj.data) ? obj.data : obj;
      const instId = inst.id ?? inst.Id ?? inst.instrutorId ?? inst.ID ?? id;
      const instNome = inst.nome ?? inst.name ?? inst.Nome ?? firstStringField(inst) ?? info.nome ?? `Instrutor #${instId}`;
      resolved.push({ id: instId, nome: instNome });
    } catch (e) {
      // skip silently
      continue;
    }
  }

  if (resolved.length === 0) {
    const fallback = Array.from(candidates.values()).map(c => ({ id: c.id, nome: c.nome ?? `Instrutor #${c.id}` }));
    console.log('Nenhum instrutor resolvido por id; usando fallback heurístico:', fallback);
    fillInstrutorSelectOptions(fallback);
    return;
  }

  console.log('Instrutores resolvidos por id:', resolved);
  fillInstrutorSelectOptions(resolved);
}

// inicializa a lista
loadPlanos();
// tentar popular o select de instrutores também
populateInstrutorSelect();

// form handlers
function showFeedback(elementId, message, isError = false) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.classList.toggle('success', !isError);
  setTimeout(() => { el.textContent = ''; el.classList.remove('error','success'); }, 5000);
}

// Instrutor form submission
const formInstrutor = document.getElementById('formInstrutor');
  if (formInstrutor) {
    formInstrutor.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = {
        nome: document.getElementById('instrNome').value.trim(),
        especialidade: document.getElementById('instrEspecialidade').value.trim(),
        turno: document.getElementById('instrTurno').value.trim(),
        salarioBase: parseFloat(document.getElementById('instrSalario').value) || 0,
        anotacoesRH: document.getElementById('instrAnotacoes').value.trim()
      };

      try {
        const res = await fetch('http://localhost:5265/api/Instrutores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });

        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`${res.status} ${txt}`);
        }

        showFeedback('feedbackInstrutor', 'Instrutor cadastrado com sucesso!');
        formInstrutor.reset();
        // update select after new instrutor
        await populateInstrutorSelect();
      } catch (err) {
        console.error('Erro ao cadastrar instrutor:', err);
        showFeedback('feedbackInstrutor', 'Erro ao cadastrar instrutor: ' + (err.message || err), true);
      }
    });
  }

// Plano submit handler
const formPlano = document.getElementById('formPlano');
if (formPlano) {
  formPlano.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = formPlano.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.textContent : null;

    const nome = document.getElementById('planoNome').value.trim();
    const objetivo = document.getElementById('planoObjetivo').value.trim();
    const duracaoSemanasRaw = document.getElementById('planoDuracao').value;
    const instrutorIdRaw = document.getElementById('planoInstrutorSelect').value; // value from select

    const duracaoSemanas = duracaoSemanasRaw === '' ? null : parseInt(duracaoSemanasRaw, 10);
    const instrutorId = instrutorIdRaw === '' ? null : parseInt(instrutorIdRaw, 10);

    if (!nome || !objetivo) {
      showFeedback('feedbackPlano', 'Preencha nome e objetivo do plano.', true);
      return;
    }
    if (duracaoSemanas == null || Number.isNaN(duracaoSemanas) || duracaoSemanas < 0) {
      showFeedback('feedbackPlano', 'Duração inválida (semanas).', true);
      return;
    }
    if (instrutorId == null || Number.isNaN(instrutorId) || instrutorId <= 0) {
      showFeedback('feedbackPlano', 'Selecione um instrutor válido antes de cadastrar.', true);
      return;
    }

    const data = {
      nome,
      objetivo,
      duracaoSemanas,
      instrutorId
    };

    try {
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Cadastrando...'; }

      const res = await fetch('http://localhost:5265/api/PlanoTreinos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });

      const text = await res.text();
      if (!res.ok) throw new Error(text || `${res.status}`);

      showFeedback('feedbackPlano', 'Plano cadastrado com sucesso!');
      formPlano.reset();
      // reset select
      const sel = document.getElementById('planoInstrutorSelect'); if (sel) sel.selectedIndex = 0;
      await loadPlanos();
    } catch (err) {
      console.error('Erro ao cadastrar plano:', err);
      showFeedback('feedbackPlano', 'Erro ao cadastrar plano: ' + (err.message || err), true);
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalBtnText; }
    }
  });
}