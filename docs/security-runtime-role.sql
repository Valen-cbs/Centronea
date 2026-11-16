-- Preparación opcional para ejecutar por el propietario en Neon SQL Editor.
-- NO cambia DATABASE_URL ni el rol actual, ni borra/modifica datos.
-- Ejecutar una vez. Las migraciones deben seguir usando el rol propietario.
BEGIN;
CREATE ROLE centronea_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO centronea_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.autos TO centronea_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE public.configuracion,
  public.media_cleanup_jobs, public.flyer_analysis_jobs TO centronea_runtime;
GRANT INSERT ON TABLE public.chat_logs TO centronea_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO centronea_runtime;
GRANT EXECUTE ON FUNCTION public.auto_photo_urls(text[], jsonb),
  public.bump_catalog_revision() TO centronea_runtime;
COMMIT;

-- Para activarlo: habilitar LOGIN y asignar una contraseña aleatoria mediante
-- el canal seguro del operador; cambiar DATABASE_URL en Vercel, verificar las
-- operaciones en staging y desplegar. No conceder neon_superuser ni membresías
-- del propietario. Este rol conserva DML administrativo: una credencial robada
-- todavía permite cambiar datos, pero no concede propiedad ni permisos DDL.
