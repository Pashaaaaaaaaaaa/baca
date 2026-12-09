CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(100) NOT NULL,
    email varchar(254) NOT NULL UNIQUE,
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS children (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name varchar(100) NOT NULL,
    age smallint NOT NULL CHECK (age BETWEEN 1 AND 18),
    pin_hash text NOT NULL,
    level smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3),
    stars integer NOT NULL DEFAULT 0 CHECK (stars >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS children_parent_idx ON children(parent_id, created_at);

CREATE TABLE IF NOT EXISTS stories (
    id varchar(64) PRIMARY KEY,
    level smallint NOT NULL CHECK (level BETWEEN 1 AND 3),
    tema varchar(50) NOT NULL,
    title varchar(200) NOT NULL,
    word_count integer NOT NULL CHECK (word_count >= 0),
    text text NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_questions (
    id varchar(64) PRIMARY KEY,
    difficulty smallint NOT NULL CHECK (difficulty BETWEEN 1 AND 5),
    prompt varchar(500) NOT NULL,
    letter_focus varchar(5) NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_options (
    question_id varchar(64) NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
    id varchar(32) NOT NULL,
    text varchar(200) NOT NULL,
    is_correct boolean NOT NULL DEFAULT false,
    PRIMARY KEY (question_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS quiz_one_correct_option_idx
    ON quiz_options(question_id) WHERE is_correct;

CREATE TABLE IF NOT EXISTS quiz_attempts (
    child_id uuid NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    question_id varchar(64) NOT NULL REFERENCES quiz_questions(id),
    selected_option_id varchar(32) NOT NULL,
    is_correct boolean NOT NULL,
    letter_focus varchar(5) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (child_id, question_id),
    FOREIGN KEY (question_id, selected_option_id)
        REFERENCES quiz_options(question_id, id)
);

CREATE TABLE IF NOT EXISTS child_mastered_words (
    child_id uuid NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    word varchar(200) NOT NULL,
    mastered_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (child_id, word)
);

CREATE TABLE IF NOT EXISTS reading_practices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    child_id uuid NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    story_id varchar(64) NOT NULL REFERENCES stories(id),
    accuracy_percent numeric(5,2) NOT NULL CHECK (accuracy_percent BETWEEN 0 AND 100),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS child_activity (
    child_id uuid NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    activity_date date NOT NULL DEFAULT current_date,
    PRIMARY KEY (child_id, activity_date)
);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    bucket_key char(64) PRIMARY KEY,
    window_started_at timestamptz NOT NULL,
    request_count integer NOT NULL CHECK (request_count >= 0)
);
CREATE INDEX IF NOT EXISTS rate_limit_window_idx ON rate_limit_buckets(window_started_at);
