<#ftl output_format="HTML" auto_esc=true>
<!doctype html>
<html><body>
<h2>Welcome to RosterFlow</h2>
<p>Hello ${user.firstName!user.username},</p>
<p>Your account is ready. Your username is <strong>${user.username}</strong>.</p>
<p><a href="${link}">Verify your email and choose a password</a></p>
<p>This link expires in ${linkExpiration} minutes. If it expires, ask your IT administrator for another welcome email.</p>
<p>Your password is set in Keycloak. IT does not receive it by email.</p>
<p>RosterFlow IT</p>
</body></html>
