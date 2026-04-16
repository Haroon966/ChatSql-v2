-- ChatSQL primary database (POSTGRES_DB=chatsql)
CREATE EXTENSION IF NOT EXISTS vector;

-- Teacher training domain (sample schema for Vanna + local dev)
CREATE TABLE IF NOT EXISTS teachers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS training_levels (
    id SERIAL PRIMARY KEY,
    level INT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS training_completions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES teachers (id) ON DELETE CASCADE,
    level INT NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (teacher_id, level)
);

INSERT INTO training_levels (level, name)
VALUES
    (0, 'Orientation'),
    (1, 'Foundations'),
    (2, 'Applied practice')
ON CONFLICT (level) DO NOTHING;

INSERT INTO teachers (name, email)
VALUES
    ('Ada Teacher', 'ada@example.com'),
    ('Basil Mentor', 'basil@example.com'),
    ('Cara Coach', 'cara@example.com')
ON CONFLICT (email) DO NOTHING;

INSERT INTO training_completions (teacher_id, level, completed_at)
SELECT t.id, 0, now() - interval '30 days'
FROM teachers t
WHERE t.email = 'ada@example.com'
ON CONFLICT (teacher_id, level) DO NOTHING;

INSERT INTO training_completions (teacher_id, level, completed_at)
SELECT t.id, 0, now() - interval '10 days'
FROM teachers t
WHERE t.email = 'basil@example.com'
ON CONFLICT (teacher_id, level) DO NOTHING;

INSERT INTO training_completions (teacher_id, level, completed_at)
SELECT t.id, 1, now() - interval '5 days'
FROM teachers t
WHERE t.email = 'ada@example.com'
ON CONFLICT (teacher_id, level) DO NOTHING;

INSERT INTO training_completions (teacher_id, level, completed_at)
SELECT t.id, 2, now() - interval '1 days'
FROM teachers t
WHERE t.email = 'ada@example.com'
ON CONFLICT (teacher_id, level) DO NOTHING;
