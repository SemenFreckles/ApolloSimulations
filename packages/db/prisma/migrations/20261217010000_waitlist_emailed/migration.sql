-- When the invite email was actually handed to the mail server (null: not sent, pass the link on by hand).
ALTER TABLE "WaitlistEntry" ADD COLUMN "emailedAt" TIMESTAMP(3);
