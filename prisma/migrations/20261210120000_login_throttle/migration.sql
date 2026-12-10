-- Wrong-password counters, so the sign-in lock works across server instances.
CREATE TABLE "LoginThrottle" (
    "key" TEXT NOT NULL,
    "fails" TIMESTAMP(3)[],
    "lockedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("key")
);
