package com.impeccableboard.spark;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class SparkCatalogTest {
    private final SparkCatalog catalog = new SparkCatalog();

    @Test
    void everySparkHasAKnownKind() {
        assertTrue(catalog.all().size() >= 30);
        catalog.all().forEach(spark -> assertTrue(SparkCatalog.KINDS.containsKey(spark.kind()), spark.kind()));
    }
}
