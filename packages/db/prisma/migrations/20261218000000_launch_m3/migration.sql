-- Launch prep M3: self-serve account deletion with a grace period.
-- (A new enum value cannot be used in the transaction that adds it, so it has a migration of its own.)
ALTER TYPE "UserStatus" ADD VALUE 'DELETING';
