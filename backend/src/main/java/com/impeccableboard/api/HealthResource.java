package com.impeccableboard.api;

import com.impeccableboard.config.BoardConfig;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;

@Path("health")
@Produces(MediaType.APPLICATION_JSON)
public class HealthResource {
    public record Health(String status, String version, String storage, String runtime) {
    }

    @GET
    public Health health() {
        return new Health("ok", BoardConfig.VERSION, "jpa-ciphertext", "jakarta-ee");
    }
}
