-- Certificate files were in a public bucket, so anyone who knew the institution id and the /verify id could open the
-- PDF without signing in. The app never uses that link: the API reads the file with the service role.
update storage.buckets set public = false where id = 'certificates';
