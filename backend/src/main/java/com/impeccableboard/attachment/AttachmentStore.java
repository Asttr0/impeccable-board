package com.impeccableboard.attachment;

import com.impeccableboard.config.BoardConfig;
import com.impeccableboard.config.BoardConfig.AttachmentLimits;
import com.impeccableboard.room.Room;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;

import java.util.Optional;

@ApplicationScoped
@Transactional
public class AttachmentStore {
    @PersistenceContext
    EntityManager em;

    @Inject
    BoardConfig config;

    @Transactional(Transactional.TxType.SUPPORTS)
    public Quota usage(String roomId) {
        Object[] row = em.createNamedQuery(Attachment.USAGE, Object[].class)
                .setParameter("roomId", roomId)
                .getSingleResult();
        return Quota.of(limits(), ((Number) row[1]).longValue(), ((Number) row[0]).intValue());
    }

    /**
     * Stores an encrypted attachment. The room row is locked first so two
     * concurrent uploads cannot both slip under the quota.
     */
    public Quota store(String roomId, String attachmentId, String mimeType, byte[] ciphertext) {
        if (ciphertext.length > limits().maxCiphertextBytes()) {
            throw new AttachmentQuotaException(AttachmentQuotaException.Code.FILE_TOO_LARGE,
                    "This file is larger than the configured per-file limit.");
        }
        em.find(Room.class, roomId, LockModeType.PESSIMISTIC_WRITE);
        if (em.find(Attachment.class, new Attachment.Key(roomId, attachmentId)) != null) {
            throw new IllegalArgumentException("An attachment with this id already exists.");
        }
        usage(roomId).checkRoomFor(ciphertext.length);
        em.persist(new Attachment(roomId, attachmentId, mimeType, ciphertext, System.currentTimeMillis()));
        em.flush();
        return usage(roomId);
    }

    @Transactional(Transactional.TxType.SUPPORTS)
    public Optional<Attachment> find(String roomId, String attachmentId) {
        return Optional.ofNullable(em.find(Attachment.class, new Attachment.Key(roomId, attachmentId)));
    }

    public boolean delete(String roomId, String attachmentId) {
        Attachment attachment = em.find(Attachment.class, new Attachment.Key(roomId, attachmentId));
        if (attachment == null) return false;
        em.remove(attachment);
        return true;
    }

    public AttachmentLimits limits() {
        return config.attachmentLimits();
    }
}
