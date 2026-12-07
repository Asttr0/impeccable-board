package com.impeccableboard.kit;

/** A kit failed validation; the message is safe to show to the user. */
public class KitException extends RuntimeException {
    public KitException(String message) {
        super(message);
    }
}
