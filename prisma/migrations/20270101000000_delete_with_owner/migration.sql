-- Deleting an account deletes its meetings, and deleting a meeting deletes its transcript.
ALTER TABLE "Meeting" DROP CONSTRAINT "Meeting_organizerId_fkey";
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Transcript" DROP CONSTRAINT "Transcript_meetingId_fkey";
ALTER TABLE "Transcript" ADD CONSTRAINT "Transcript_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
