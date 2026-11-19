import { getSql } from '../_lib/db.ts';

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
    await sql`
      INSERT INTO chat_logs (
        ip_usuario, session_id, mensaje_usuario, respuesta_ia, modelo_usado, flag_riesgo, metadata
      ) VALUES (
        ${ip}, ${sessionId}, ${userMessage}, ${aiResponse}, ${modelUsed}, ${riskFlag}, ${JSON.stringify(metadata)}
      )
    `;
  } catch (error) {
    console.error('[ChatLog Error] Error al registrar log de chat en Neon:', error);
  }
}
