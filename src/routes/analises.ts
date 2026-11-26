// =============================================================================
// ANÁLISES DO TREINO — resumo da análise de golpes (gerado no aparelho)
// Aluno salva e vê as suas; professor (admin) vê todas e comenta.
// Auth: JWT Bearer token (mesmo padrão de authRoutes.ts)
// =============================================================================

import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import jwt from 'jsonwebtoken';

const router     = Router();
const pool       = new Pool({ connectionString: process.env.DATABASE_URL });
const JWT_SECRET = process.env.JWT_SECRET ?? 'floquinho1@';

function getAuth(req: Request): { user_id: number; role: string } | null {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(auth.slice(7), JWT_SECRET) as any;
    const userId = Number(payload.user_id ?? payload.id);
    if (!Number.isFinite(userId)) return null;
    return { user_id: userId, role: String(payload.role ?? '') };
  } catch {
    return null;
  }
}

const inteiro = (v: unknown, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};

const COLUNAS = `a.id, a.user_id, a.criado_em, a.origem, a.mao, a.duracao_s, a.golpes_total, a.golpes_validos,
  a.resumo, a.parecer, a.comentario_professor, a.comentado_em, u.nome AS aluno_nome, u.foto_url AS aluno_foto`;

// POST /analises — aluno salva uma análise
router.post('/', async (req: Request, res: Response) => {
  const me = getAuth(req);
  if (!me) return res.status(401).json({ error: 'Faça login novamente.' });

  const resumo = req.body?.resumo;
  if (!resumo || typeof resumo !== 'object') return res.status(400).json({ error: 'Resumo da análise ausente.' });
  const resumoTxt = JSON.stringify(resumo);
  if (resumoTxt.length > 60_000) return res.status(413).json({ error: 'Análise grande demais.' });

  const origem = req.body?.origem === 'video' ? 'video' : 'camera';
  const mao    = req.body?.mao === 'canhoto' ? 'canhoto' : 'destro';

  const { rows } = await pool.query(
    `INSERT INTO analises_treino (user_id, origem, mao, duracao_s, golpes_total, golpes_validos, resumo, parecer)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
     RETURNING id, criado_em`,
    [
      me.user_id, origem, mao,
      inteiro(req.body?.duracao_s, 6 * 3600),
      inteiro(req.body?.golpes_total, 100_000),
      inteiro(req.body?.golpes_validos, 100_000),
      resumoTxt,
      String(req.body?.parecer ?? '').slice(0, 8000),
    ],
  );
  res.status(201).json(rows[0]);
});

// GET /analises/minhas — análises do próprio aluno
router.get('/minhas', async (req: Request, res: Response) => {
  const me = getAuth(req);
  if (!me) return res.status(401).json({ error: 'Faça login novamente.' });
  const { rows } = await pool.query(
    `SELECT ${COLUNAS} FROM analises_treino a JOIN users u ON u.id = a.user_id
     WHERE a.user_id = $1 ORDER BY a.criado_em DESC LIMIT 50`,
    [me.user_id],
  );
  res.json(rows);
});

// GET /analises — professor: todas (as sem comentário primeiro)
router.get('/', async (req: Request, res: Response) => {
  const me = getAuth(req);
  if (!me) return res.status(401).json({ error: 'Faça login novamente.' });
  if (me.role !== 'admin') return res.status(403).json({ error: 'Apenas o professor.' });
  const { rows } = await pool.query(
    `SELECT ${COLUNAS} FROM analises_treino a JOIN users u ON u.id = a.user_id
     ORDER BY (a.comentario_professor IS NULL) DESC, a.criado_em DESC LIMIT 100`,
  );
  res.json(rows);
});

// PATCH /analises/:id/comentario — professor comenta
router.patch('/:id/comentario', async (req: Request, res: Response) => {
  const me = getAuth(req);
  if (!me) return res.status(401).json({ error: 'Faça login novamente.' });
  if (me.role !== 'admin') return res.status(403).json({ error: 'Apenas o professor.' });

  const id = Number(req.params.id);
  const texto = String(req.body?.comentario ?? '').trim().slice(0, 4000);
  const { rows } = await pool.query(
    `UPDATE analises_treino
        SET comentario_professor = NULLIF($2, ''),
            comentado_em = CASE WHEN $2 = '' THEN NULL ELSE NOW() END,
            comentado_por = $3
      WHERE id = $1
      RETURNING id, comentario_professor, comentado_em`,
    [id, texto, me.user_id],
  );
  if (!rows.length) return res.status(404).json({ error: 'Análise não encontrada.' });
  res.json(rows[0]);
});

// DELETE /analises/:id — dono ou professor
router.delete('/:id', async (req: Request, res: Response) => {
  const me = getAuth(req);
  if (!me) return res.status(401).json({ error: 'Faça login novamente.' });
  const { rowCount } = await pool.query(
    `DELETE FROM analises_treino WHERE id = $1 AND (user_id = $2 OR $3 = 'admin')`,
    [Number(req.params.id), me.user_id, me.role],
  );
  if (!rowCount) return res.status(404).json({ error: 'Análise não encontrada.' });
  res.json({ ok: true });
});

export { router as analisesRouter };
