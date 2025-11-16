import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Bone } from "lucide-react";

const dinosaurs = [
  {
    name: "Tyrannosaurus Rex",
    era: "Late Cretaceous",
    diet: "Carnivore",
    length: "12-13 meters",
    description: "One of the largest land carnivores of all time"
  },
  {
    name: "Triceratops",
    era: "Late Cretaceous",
    diet: "Herbivore",
    length: "8-9 meters",
    description: "Known for its three horns and large bony frill"
  },
  {
    name: "Velociraptor",
    era: "Late Cretaceous",
    diet: "Carnivore",
    length: "2 meters",
    description: "Small but intelligent pack hunter"
  },
  {
    name: "Brachiosaurus",
    era: "Late Jurassic",
    diet: "Herbivore",
    length: "25 meters",
    description: "One of the tallest and largest dinosaurs"
  },
  {
    name: "Stegosaurus",
    era: "Late Jurassic",
    diet: "Herbivore",
    length: "9 meters",
    description: "Famous for its distinctive back plates and spiked tail"
  },
  {
    name: "Pteranodon",
    era: "Late Cretaceous",
    diet: "Carnivore",
    length: "7m wingspan",
    description: "Flying reptile with a distinctive head crest"
  }
];

export default function Dinosaurs() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <Bone className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Dinosaurs</h1>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-6xl">
        <div className="mb-8">
          <h2 className="text-3xl font-bold mb-2">Discover Prehistoric Giants</h2>
          <p className="text-muted-foreground">
            Explore fascinating facts about the dinosaurs that ruled Earth millions of years ago
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {dinosaurs.map((dino, index) => (
            <Card key={index} className="hover-elevate" data-testid={`card-dinosaur-${index}`}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bone className="h-5 w-5 text-primary" />
                  {dino.name}
                </CardTitle>
                <CardDescription>{dino.era}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Diet:</span>
                  <span className="font-medium">{dino.diet}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Length:</span>
                  <span className="font-medium">{dino.length}</span>
                </div>
                <p className="text-sm text-muted-foreground mt-4">
                  {dino.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
