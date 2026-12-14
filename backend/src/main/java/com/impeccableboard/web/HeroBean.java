package com.impeccableboard.web;

import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Named;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;

/**
 * Content of the landing hero. The example notebook page has a twin that the cursor
 * lens reveals: the same notes, really sealed with AES-GCM under a throwaway key, so
 * the hero shows what the server stores instead of a made-up scramble.
 */
@Named("hero")
@ApplicationScoped
public class HeroBean {
    public record Note(String text, String color, String reaction, String sealed) {
    }

    public record Task(String text, String due, boolean done, String sealed) {
    }

    /** Topics the writing pad types out while it is empty. */
    static final List<String> EXAMPLES = List.of(
            "What should our final-year project be about?",
            "How could the canteen waste less food?",
            "What could we build this weekend?",
            "Which question will our paper answer?");

    private List<Note> notes;
    private List<Task> tasks;
    private String sealedTitle;
    private String sealedPlan;

    @PostConstruct
    void seal() {
        try {
            KeyGenerator generator = KeyGenerator.getInstance("AES");
            generator.init(256);
            SecretKey key = generator.generateKey();
            SecureRandom random = new SecureRandom();
            sealedTitle = seal(key, random, "Final-year project ideas");
            notes = List.of(
                    note(key, random, "Food-waste map for the canteen", "yellow", "🔥 3"),
                    note(key, random, "Study-buddy matcher", "pink", null),
                    note(key, random, "Bike-share for the dorms", "green", "❤️ 2"),
                    note(key, random, "Second-hand textbook swap", "blue", "💡 1"));
            sealedPlan = seal(key, random, "The plan");
            tasks = List.of(
                    task(key, random, "Survey 20 students", "Noor · Mon", true),
                    task(key, random, "Map the canteen bins", "Sam · Wed", false),
                    task(key, random, "Demo to the class", "All · Fri", false));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("AES-GCM is not available", e);
        }
    }

    private static Note note(SecretKey key, SecureRandom random, String text, String color, String reaction)
            throws GeneralSecurityException {
        return new Note(text, color, reaction, seal(key, random, text));
    }

    private static Task task(SecretKey key, SecureRandom random, String text, String due, boolean done)
            throws GeneralSecurityException {
        return new Task(text, due, done, seal(key, random, text + " " + due));
    }

    /** iv + ciphertext, base64, the way an envelope looks on the wire. */
    static String seal(SecretKey key, SecureRandom random, String text) throws GeneralSecurityException {
        byte[] iv = new byte[12];
        random.nextBytes(iv);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
        byte[] body = cipher.doFinal(text.getBytes(StandardCharsets.UTF_8));
        byte[] out = new byte[iv.length + body.length];
        System.arraycopy(iv, 0, out, 0, iv.length);
        System.arraycopy(body, 0, out, iv.length, body.length);
        return Base64.getEncoder().withoutPadding().encodeToString(out);
    }

    public List<Note> getNotes() {
        return notes;
    }

    public List<Task> getTasks() {
        return tasks;
    }

    public String getSealedPlan() {
        return sealedPlan;
    }

    public String getSealedTitle() {
        return sealedTitle;
    }

    public List<String> getExamples() {
        return EXAMPLES;
    }

    /** The examples as one attribute value for the pad script, separated by "|". */
    public String getExampleLines() {
        return String.join("|", EXAMPLES);
    }
}
