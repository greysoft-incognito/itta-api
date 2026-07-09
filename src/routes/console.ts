import { Schedule } from '@arkstack/scheduler'

/*
 * Console schedule
 *
 * Define your scheduled tasks here. In production, run them with a single system
 * cron entry:
 *
 *   * * * * * cd /path/to/app && npx ark schedule:run >> /dev/null 2>&1
 *
 * During development, run `ark schedule:work` to evaluate tasks every minute.
 */

// NOTE: the queue worker (`ark queue:work`) is a long-running daemon — run it
// under a process manager (pm2/systemd), NOT on a schedule. The scheduler is for
// periodic maintenance commands, e.g. flipping past-deadline orders / sweeping
// media (see MaintenanceRunCommand). Enable once wired for cron:
//
// Schedule.command('maintenance:run').hourly().withoutOverlapping()

void Schedule
