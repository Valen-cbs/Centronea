-- La revisión se modifica dentro de la misma transacción que el inventario o
-- la cotización. El UPSERT serializa escritores concurrentes: no hay relojes de
-- instancias, incrementos perdidos ni escrituras confirmadas sin invalidación.
-- Un lote puede avanzar varias revisiones; sólo importa que sean monótonas.
-- Todo el DDL se instala en una transacción, también con el runner Neon HTTP.
DO $$
BEGIN
  INSERT INTO configuracion (clave, valor, actualizado_en)
  VALUES ('catalog_version', '0', now())
  ON CONFLICT (clave) DO NOTHING;

  -- Durante un deploy gradual todavía pueden escribir instancias anteriores
  -- que proponen Date.now(). Tampoco ellas pueden bajar o repetir la revisión.
  EXECUTE $function$
    CREATE OR REPLACE FUNCTION trg_catalog_revision_guard() RETURNS trigger AS $body$
    DECLARE
      previous_revision numeric := 0;
      proposed_revision numeric := 0;
    BEGIN
      IF NEW.clave <> 'catalog_version' THEN RETURN NEW; END IF;
      IF NEW.valor ~ '^[0-9]+$' THEN proposed_revision := NEW.valor::numeric; END IF;
      IF TG_OP = 'UPDATE' THEN
        IF OLD.valor ~ '^[0-9]+$' THEN previous_revision := OLD.valor::numeric; END IF;
        NEW.valor := GREATEST(previous_revision + 1, proposed_revision)::text;
      ELSE
        NEW.valor := proposed_revision::text;
      END IF;
      RETURN NEW;
    END;
    $body$ LANGUAGE plpgsql
  $function$;

  EXECUTE $function$
    CREATE OR REPLACE FUNCTION bump_catalog_revision() RETURNS text AS $body$
    DECLARE
      revision text;
    BEGIN
      INSERT INTO configuracion (clave, valor, actualizado_en)
      VALUES ('catalog_version', '1', now())
      ON CONFLICT (clave) DO UPDATE
      SET valor = ((CASE WHEN configuracion.valor ~ '^[0-9]+$'
        THEN configuracion.valor::numeric ELSE 0 END) + 1)::text,
        actualizado_en = now()
      RETURNING valor INTO revision;
      RETURN revision;
    END;
    $body$ LANGUAGE plpgsql
  $function$;

  EXECUTE $function$
    CREATE OR REPLACE FUNCTION trg_autos_catalog_revision() RETURNS trigger AS $body$
    BEGIN
      IF TG_OP = 'UPDATE' THEN
        IF NEW IS NOT DISTINCT FROM OLD THEN RETURN NULL; END IF;
      END IF;
      PERFORM bump_catalog_revision();
      RETURN NULL;
    END;
    $body$ LANGUAGE plpgsql
  $function$;

  EXECUTE $function$
    CREATE OR REPLACE FUNCTION trg_rate_catalog_revision() RETURNS trigger AS $body$
    BEGIN
      IF NEW.clave <> 'usd_to_ars_rate' THEN RETURN NULL; END IF;
      IF TG_OP = 'UPDATE' THEN
        IF NEW.valor IS NOT DISTINCT FROM OLD.valor THEN RETURN NULL; END IF;
      END IF;
      PERFORM bump_catalog_revision();
      RETURN NULL;
    END;
    $body$ LANGUAGE plpgsql
  $function$;

  DROP TRIGGER IF EXISTS trg_autos_catalog_revision ON autos;
  CREATE TRIGGER trg_autos_catalog_revision
    AFTER INSERT OR UPDATE OR DELETE ON autos
    FOR EACH ROW EXECUTE FUNCTION trg_autos_catalog_revision();

  DROP TRIGGER IF EXISTS trg_rate_catalog_revision ON configuracion;
  CREATE TRIGGER trg_rate_catalog_revision
    AFTER INSERT OR UPDATE ON configuracion
    FOR EACH ROW EXECUTE FUNCTION trg_rate_catalog_revision();

  DROP TRIGGER IF EXISTS trg_catalog_revision_guard ON configuracion;
  CREATE TRIGGER trg_catalog_revision_guard
    BEFORE INSERT OR UPDATE ON configuracion
    FOR EACH ROW EXECUTE FUNCTION trg_catalog_revision_guard();
END;
$$;
