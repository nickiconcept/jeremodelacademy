-- Behavioral Domains Import for jeremode_jma_school
-- Safe for existing live tables: uses auto-increment IDs and skips exact (name, target_section) duplicates.
-- Total: 21 Affective + 13 Psychomotor = 34 skills.

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET NAMES utf8mb4;
START TRANSACTION;

-- Affective / Character Development Skills (7 all, 7 primary, 7 secondary)
INSERT IGNORE INTO `affective_skills` (`name`, `target_section`) VALUES
('Attentiveness', 'all'),
('Honesty', 'all'),
('Neatness', 'all'),
('Perseverance', 'all'),
('Politeness', 'all'),
('Punctuality', 'all'),
('Readers Club', 'all'),
('Attitude to School Work', 'primary'),
('Cooperation with others', 'primary'),
('Emotional Stability', 'primary'),
('Health', 'primary'),
('Helping Others', 'primary'),
('Leadership', 'primary'),
('Speaking/Handwriting', 'primary'),
('Initiative', 'secondary'),
('Organization Ability', 'secondary'),
('Peer Relationship', 'secondary'),
('Rel. with other stud.', 'secondary'),
('Rel. With Staffs', 'secondary'),
('Sense of Resp.', 'secondary'),
('Spirit of cooperation', 'secondary');

-- Psychomotor / Practical Skills (2 all, 4 primary, 7 secondary)
INSERT IGNORE INTO `psychomotor_skills` (`name`, `target_section`) VALUES
('Handwriting', 'all'),
('Sports & Games', 'all'),
('Drawing & Tools', 'primary'),
('Handling Tools', 'primary'),
('Musical Skills', 'primary'),
('Verbal Fluency', 'primary'),
('Arabic/Calligraphic', 'secondary'),
('Clubs', 'secondary'),
('Craft/Art', 'secondary'),
('Drama/Singing', 'secondary'),
('Fluency', 'secondary'),
('Handling of tools/labs & workshop', 'secondary'),
('Press Club', 'secondary');

COMMIT;
