-- Análise do treino (Biomecânica): resumo gerado no aparelho + comentário do professor.
CREATE TABLE IF NOT EXISTS analises_treino (
  id                    SERIAL PRIMARY KEY,
  user_id               INTEGER NOT NULL,
  criado_em             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  origem                TEXT NOT NULL DEFAULT 'camera',
  mao                   TEXT NOT NULL DEFAULT 'destro',
  duracao_s             INTEGER NOT NULL DEFAULT 0,
  golpes_total          INTEGER NOT NULL DEFAULT 0,
  golpes_validos        INTEGER NOT NULL DEFAULT 0,
  resumo                JSONB NOT NULL,
  parecer               TEXT NOT NULL DEFAULT '',
  comentario_professor  TEXT,
  comentado_em          TIMESTAMPTZ,
  comentado_por         INTEGER
);

CREATE INDEX IF NOT EXISTS analises_treino_user_idx ON analises_treino (user_id, criado_em DESC);
