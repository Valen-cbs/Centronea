import { getSql } from '../_lib/db.js';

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
}) {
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
