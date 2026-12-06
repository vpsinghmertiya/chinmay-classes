-- Add Science, Social Science, Sanskrit as choosable subjects (safe to re-run)
insert into subjects (name, language) values
 ('Science','English'),
 ('Social Science','English'),
 ('Sanskrit','Sanskrit')
on conflict (name) do nothing;
