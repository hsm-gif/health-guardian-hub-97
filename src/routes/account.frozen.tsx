import { createFileRoute, Link } from "@tanstack/react-router";
import { Lock, Mail, Phone, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/account/frozen")({
  component: FrozenPage,
  head: () => ({
    meta: [
      { title: "Compte en attente d'activation — MediLink" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function FrozenPage() {
  const { user } = useAuth();

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <Card className="max-w-xl w-full border-amber-500/40">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 text-amber-600">
            <Lock className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl">Votre période d'essai est terminée</CardTitle>
          <p className="text-muted-foreground">
            Votre essai gratuit de 7 jours est arrivé à échéance. Pour
            réactiver votre compte et continuer à utiliser MediLink, merci de
            contacter notre service commercial.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <a
              href="mailto:commercial@medilink.test?subject=Activation%20de%20mon%20compte%20MediLink"
              className="flex items-center gap-3 hover:text-primary"
            >
              <Mail className="h-5 w-5 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Email commercial</p>
                <p className="font-medium">commercial@medilink.test</p>
              </div>
            </a>
            <a href="tel:+33000000000" className="flex items-center gap-3 hover:text-primary">
              <Phone className="h-5 w-5 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Téléphone</p>
                <p className="font-medium">+33 0 00 00 00 00</p>
              </div>
            </a>
          </div>

          {user?.email && (
            <p className="text-xs text-muted-foreground text-center">
              Référence de votre compte&nbsp;: <span className="font-mono">{user.email}</span>
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button asChild className="flex-1">
              <Link to="/contact">
                <Mail className="h-4 w-4" />
                Formulaire de contact
              </Link>
            </Button>
            <Button variant="outline" className="flex-1" onClick={signOut}>
              <ArrowLeft className="h-4 w-4" />
              Se déconnecter
            </Button>
          </div>

          <p className="text-xs text-muted-foreground text-center pt-2">
            Vos données restent conservées en sécurité pendant 30 jours. Aucune
            information ne sera perdue à la réactivation.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
