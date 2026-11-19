import { getSql } from '../_lib/db.ts';
import { createHmac } from 'node:crypto';

export interface ChatAuditRecord {
  ip?: string | null;
  sessionId?: string | null;
  userMessage?: string;
  aiResponse?: string;
  modelUsed?: string;
  riskFlag?: boolean;
  metadata?: Record<string, unknown>;
}

/**
 * Guarda una interacción de chat para auditoría y seguridad.
 */
export async function saveChatLog({
  ip = null,
  sessionId = null,
  userMessage = '',
  aiResponse = '',
  modelUsed = 'unknown',
  riskFlag = false,
  metadata = {},
}: ChatAuditRecord) {
  try {
    const sql = getSql();
    const key = process.env.CHAT_AUDIT_HMAC_KEY;
    const pseudonym = (scope: string, value: string | null) => key && value
      ? createHmac('sha256', key).update(`${scope}:${value}`).digest('hex') : null;
    await sql`
      INSERT INTO chat_logs (
        ip_usuario, session_id, mensaje_usuario, respuesta_ia, modelo_usado, flag_riesgo, metadata
      ) VALUES (
        ${pseudonym('ip', ip)}, ${pseudonym('session', sessionId)}, ${''}, ${''}, ${modelUsed}, ${riskFlag},
        ${JSON.stringify({ ...metadata, inputLength: userMessage.length, outputLength: aiResponse.length })}
      )
    `;
  } catch (error) {
    console.error('[ChatLog Error] Error al registrar log de chat en Neon:', error);
  }
}

export async function pruneChatLogs() {
  const configured = process.env.CHAT_AUDIT_RETENTION_DAYS;
  if (!configured) return;
  const days = Number(configured);
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('CHAT_AUDIT_RETENTION_DAYS debe estar entre 1 y 90.');
  await getSql()`
    DELETE FROM chat_logs WHERE id IN (
      SELECT id FROM chat_logs WHERE creado_en < now() - make_interval(days => ${days}::int)
      ORDER BY creado_en LIMIT 1000
    )
  `;
}
