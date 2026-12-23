-- Travas no banco: mesmo um erro na aplicação não altera uma versão aprovada nem o registro da aprovação.
-- Exclusões em cascata (projeto, estúdio ou conta) continuam possíveis: quando elas chegam aqui,
-- o registro "pai" já não existe, e a consulta à trava não encontra nada.

CREATE FUNCTION assert_version_unlocked(vid text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE locked timestamp;
BEGIN
  -- FOR SHARE espera uma aprovação em andamento terminar antes de decidir.
  SELECT locked_at INTO locked FROM versions WHERE id = vid FOR SHARE;
  IF locked IS NOT NULL THEN
    RAISE EXCEPTION 'VERSION_LOCKED' USING ERRCODE = 'check_violation';
  END IF;
END $$;

CREATE FUNCTION guard_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.locked_at IS NULL THEN
    RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM pieces WHERE id = OLD.piece_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'VERSION_LOCKED' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER versions_guard BEFORE UPDATE OR DELETE ON versions FOR EACH ROW EXECUTE FUNCTION guard_version();

CREATE FUNCTION guard_page() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM assert_version_unlocked(OLD.version_id);
    RETURN OLD;
  END IF;
  PERFORM assert_version_unlocked(NEW.version_id);
  RETURN NEW;
END $$;
CREATE TRIGGER pages_guard BEFORE INSERT OR UPDATE OR DELETE ON pages FOR EACH ROW EXECUTE FUNCTION guard_page();

-- Em comentários, os campos de controle interno (aviso enviado, responsável, levado adiante) podem mudar.
CREATE FUNCTION guard_comment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM assert_version_unlocked(OLD.version_id);
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND
     (to_jsonb(NEW) - 'notified_at' - 'assignee_id' - 'carried_at') = (to_jsonb(OLD) - 'notified_at' - 'assignee_id' - 'carried_at') THEN
    RETURN NEW;
  END IF;
  PERFORM assert_version_unlocked(NEW.version_id);
  RETURN NEW;
END $$;
CREATE TRIGGER comments_guard BEFORE INSERT OR UPDATE OR DELETE ON comments FOR EACH ROW EXECUTE FUNCTION guard_comment();

CREATE FUNCTION guard_comment_child() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE vid text;
BEGIN
  IF TG_OP = 'UPDATE' AND (to_jsonb(NEW) - 'notified_at') = (to_jsonb(OLD) - 'notified_at') THEN
    RETURN NEW;
  END IF;
  SELECT version_id INTO vid FROM comments WHERE id = CASE TG_OP WHEN 'DELETE' THEN OLD.comment_id ELSE NEW.comment_id END;
  PERFORM assert_version_unlocked(vid);
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER replies_guard BEFORE INSERT OR UPDATE OR DELETE ON replies FOR EACH ROW EXECUTE FUNCTION guard_comment_child();
CREATE TRIGGER attachments_guard BEFORE INSERT OR UPDATE OR DELETE ON attachments FOR EACH ROW EXECUTE FUNCTION guard_comment_child();

-- Registro de decisão: só o caminho do comprovante pode ser preenchido, uma única vez.
CREATE FUNCTION guard_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (SELECT 1 FROM versions WHERE id = OLD.version_id) THEN RETURN OLD; END IF;
  ELSIF OLD.receipt_key IS NULL AND (to_jsonb(NEW) - 'receipt_key') = (to_jsonb(OLD) - 'receipt_key') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'DECISION_IMMUTABLE' USING ERRCODE = 'check_violation';
END $$;
CREATE TRIGGER decisions_guard BEFORE UPDATE OR DELETE ON decisions FOR EACH ROW EXECUTE FUNCTION guard_decision();

-- Posições sempre relativas.
ALTER TABLE comments ADD CONSTRAINT comments_anchor_relative CHECK (
  x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1 AND
  ((w IS NULL AND h IS NULL) OR (w > 0 AND h > 0 AND x + w <= 1.00001 AND y + h <= 1.00001))
);
