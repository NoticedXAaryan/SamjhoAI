-- AlterTable
ALTER TABLE "Meeting" ADD COLUMN     "locked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "waitingRoom" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Transcript" ADD COLUMN     "segmentId" TEXT;

-- CreateTable
CREATE TABLE "MeetingParticipant" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "isGuest" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MeetingParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MeetingParticipant_meetingId_status_idx" ON "MeetingParticipant"("meetingId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingParticipant_meetingId_participantId_key" ON "MeetingParticipant"("meetingId", "participantId");

-- CreateIndex
CREATE INDEX "Meeting_organizerId_status_startsAt_idx" ON "Meeting"("organizerId", "status", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Transcript_meetingId_segmentId_key" ON "Transcript"("meetingId", "segmentId");

-- AddForeignKey
ALTER TABLE "MeetingParticipant" ADD CONSTRAINT "MeetingParticipant_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

