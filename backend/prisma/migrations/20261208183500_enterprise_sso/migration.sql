-- Additive migration for Enterprise OIDC Single Sign-On (SSO) connections

CREATE TABLE IF NOT EXISTS "SsoConnection" (
    "id" SERIAL NOT NULL,
    "organizationName" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "protocol" TEXT NOT NULL DEFAULT 'oidc',
    "issuerUrl" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "clientSecret" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SsoConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SsoConnection_domain_key" ON "SsoConnection"("domain");
