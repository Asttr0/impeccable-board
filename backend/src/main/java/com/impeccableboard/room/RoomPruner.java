package com.impeccableboard.room;

import jakarta.annotation.Resource;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.enterprise.event.Shutdown;
import jakarta.enterprise.event.Startup;
import jakarta.enterprise.concurrent.ManagedScheduledExecutorService;
import jakarta.inject.Inject;

import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.logging.Level;
import java.util.logging.Logger;

/** Removes expired rooms at startup and then every hour (Jakarta Concurrency). */
@ApplicationScoped
public class RoomPruner {
    private static final Logger LOG = Logger.getLogger(RoomPruner.class.getName());

    @Resource
    ManagedScheduledExecutorService scheduler;

    @Inject
    RoomStore store;

    private ScheduledFuture<?> task;

    void start(@Observes Startup event) {
        task = scheduler.scheduleAtFixedRate(this::prune, 0, 1, TimeUnit.HOURS);
    }

    void stop(@Observes Shutdown event) {
        if (task != null) task.cancel(false);
    }

    void prune() {
        try {
            int removed = store.pruneExpired();
            if (removed > 0) LOG.info(() -> "Pruned " + removed + " expired room(s)");
        } catch (RuntimeException e) {
            LOG.log(Level.WARNING, "Room pruning failed", e);
        }
    }
}
