-- Phase 6: starter topics for Class 1 (id 2) and Class 2 (id 3). Edit freely on the Topics page.
-- For Classes 3-10 use the "Add many topics at once" box on the Topics page.
insert into topics (class_id, subject_id, name, sequence, learning_objective)
select v.c, s.id, v.n, v.q, v.o
from (values
 (2,'English','Alphabet and phonics revision',1,'Recognise letters and their sounds'),
 (2,'English','Three-letter words',2,'Read and write simple CVC words'),
 (2,'English','Sight words',3,'Read common words by sight'),
 (2,'English','Naming words (nouns)',4,'Identify names of people, places, things'),
 (2,'English','Action words (verbs)',5,'Identify action words'),
 (2,'English','Opposites',6,'Learn simple opposite words'),
 (2,'English','Simple sentences',7,'Read and write short sentences'),
 (2,'Mathematics','Numbers 1 to 50',1,'Read, write and order numbers to 50'),
 (2,'Mathematics','Numbers 51 to 100',2,'Read, write and order numbers to 100'),
 (2,'Mathematics','Tens and ones',3,'Understand place value of two-digit numbers'),
 (2,'Mathematics','Addition up to 20',4,'Add numbers with sum up to 20'),
 (2,'Mathematics','Subtraction up to 20',5,'Subtract within 20'),
 (2,'Mathematics','Shapes and patterns',6,'Identify shapes and continue patterns'),
 (2,'Mathematics','Days, weeks and time',7,'Days of the week, reading the hour'),
 (2,'Mental Ability','Patterns and sequences',1,'Continue patterns'),
 (2,'Mental Ability','Odd one out',2,'Pick the odd one out'),
 (2,'Mental Ability','Classification',3,'Group things by kind'),
 (2,'Mental Ability','Simple analogies',4,'Find the matching pair relationship'),
 (2,'Mental Ability','Logical reasoning',5,'Simple reasoning questions'),
 (3,'English','Nouns',1,'Common and proper nouns'),
 (3,'English','Pronouns',2,'He, she, it, they and others'),
 (3,'English','Verbs',3,'Action words and their use'),
 (3,'English','Adjectives',4,'Describing words'),
 (3,'English','Singular and plural',5,'Change words between singular and plural'),
 (3,'English','Opposites and rhyming words',6,'Antonyms and rhymes'),
 (3,'English','Reading comprehension',7,'Answer questions from a short passage'),
 (3,'English','Writing sentences',8,'Write correct sentences'),
 (3,'Mathematics','Numbers up to 1000',1,'Read, write and order three-digit numbers'),
 (3,'Mathematics','Place value',2,'Hundreds, tens and ones'),
 (3,'Mathematics','Addition with carrying',3,'Add two- and three-digit numbers'),
 (3,'Mathematics','Subtraction with borrowing',4,'Subtract two- and three-digit numbers'),
 (3,'Mathematics','Multiplication tables 2 to 5',5,'Learn and use tables 2 to 5'),
 (3,'Mathematics','Multiplication tables 6 to 10',6,'Learn and use tables 6 to 10'),
 (3,'Mathematics','Time and calendar',7,'Read time, use a calendar'),
 (3,'Mathematics','Money and measurement',8,'Simple money and measurement problems'),
 (3,'Mental Ability','Number patterns',1,'Complete number series'),
 (3,'Mental Ability','Odd one out',2,'Find the odd one out'),
 (3,'Mental Ability','Analogies',3,'Complete word and picture analogies'),
 (3,'Mental Ability','Series completion',4,'Complete picture and letter series'),
 (3,'Mental Ability','Logical reasoning',5,'Reasoning and puzzles')
) as v(c, sname, n, q, o)
join subjects s on s.name = v.sname
on conflict (class_id, subject_id, name) do nothing;
